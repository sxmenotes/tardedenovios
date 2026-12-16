-- ============================================================================
-- Tardes de Novios v2 · Esquema Supabase limpio desde cero (PostgreSQL 17)
-- Red de Proveedores del Maule
-- ============================================================================
-- Seguridad y rendimiento:
-- 1. Helpers internos y triggers aislados en esquema no expuesto `private`.
-- 2. RLS activo en todas las tablas públicas con `(select auth.uid())`.
-- 3. `REVOKE ALL FROM PUBLIC` en todas las funciones SECURITY DEFINER.
-- 4. Bloqueo determinístico `FOR UPDATE` para inscripción multi-evento y check-in.
-- 5. Índices en todas las claves foráneas y búsquedas frecuentes.
-- ============================================================================

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- Internal helpers (private schema, never exposed via Data API)
-- ----------------------------------------------------------------------------
create or replace function private.tdn_abbreviation(p_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    nullif(
      left(
        string_agg(left(word, 1), '' order by pos),
        6
      ),
      ''
    ),
    'TDN'
  )
  from regexp_split_to_table(
    regexp_replace(
      translate(upper(coalesce(p_name, '')), 'ÁÉÍÓÚÜÑ', 'AEIOUUN'),
      '[^A-Z0-9]+',
      ' ',
      'g'
    ),
    ' +'
  ) with ordinality as t(word, pos)
  where word <> '';
$$;

create or replace function private.tdn_slugify(p_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select trim(both '-' from regexp_replace(
    lower(translate(coalesce(p_name, ''), 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunAEIOUUN')),
    '[^a-z0-9]+',
    '-',
    'g'
  ));
$$;

-- ----------------------------------------------------------------------------
-- Tables
-- ----------------------------------------------------------------------------

-- 1. Staff profiles (linked to auth.users)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null default '',
  role text not null check (role in ('admin', 'coordinator', 'reception')),
  active boolean not null default true,
  event_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (cardinality(event_ids) <= 50)
);

-- 2. Events (Tardes de Novios)
create table public.events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null check (char_length(trim(name)) between 2 and 140),
  city text not null default '' check (char_length(city) <= 100),
  location text not null check (char_length(trim(location)) between 2 and 240),
  maps_url text not null default '' check (char_length(maps_url) <= 500),
  description text not null default '' check (char_length(description) <= 3000),
  cover_image_url text not null default '' check (char_length(cover_image_url) <= 1000),
  starts_at timestamptz not null,
  ends_at timestamptz,
  opens_at timestamptz not null,
  closes_at timestamptz not null,
  timezone text not null default 'America/Santiago',
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'open', 'closed', 'archived')),
  capacity integer not null check (capacity between 1 and 100000),
  reserved_people integer not null default 0,
  admitted_people integer not null default 0,
  registration_count integer not null default 0,
  abbreviation text not null default 'TDN',
  last_ticket_number bigint not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (opens_at < closes_at),
  check (closes_at <= starts_at),
  check (ends_at is null or ends_at > starts_at),
  check (reserved_people between 0 and capacity),
  check (admitted_people between 0 and reserved_people),
  check (registration_count >= 0)
);

create index events_starts_at_idx on public.events (starts_at asc);
create index events_status_idx on public.events (status);
create index events_created_by_idx on public.events (created_by);

-- 3. Public events projection (safe for anon + Realtime)
create table public.public_events (
  id uuid primary key references public.events(id) on delete cascade,
  slug text not null,
  name text not null,
  city text not null,
  location text not null,
  maps_url text not null,
  description text not null,
  cover_image_url text not null,
  starts_at timestamptz not null,
  ends_at timestamptz,
  opens_at timestamptz not null,
  closes_at timestamptz not null,
  timezone text not null,
  status text not null,
  capacity integer not null,
  reserved_people integer not null
);

-- 4. Registrations (1 row per couple per event; grouped by booking_group_id)
create table public.registrations (
  id uuid primary key default gen_random_uuid(),
  booking_group_id uuid not null default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete restrict,
  ticket_code text not null unique,
  registration_number bigint not null check (registration_number > 0),
  access_token text not null unique,
  names text not null check (char_length(trim(names)) between 2 and 160),
  email text not null check (email = lower(trim(email))),
  phone text not null check (char_length(trim(phone)) between 7 and 35),
  wedding_date date,
  city text not null check (char_length(trim(city)) between 1 and 100),
  source text not null check (char_length(trim(source)) between 1 and 100),
  comments text not null default '' check (char_length(comments) <= 1000),
  party_size integer not null check (party_size between 1 and 2),
  admitted integer not null default 0 check (admitted between 0 and party_size),
  status text not null default 'confirmed' check (status in ('confirmed', 'cancelled')),
  privacy_accepted boolean not null check (privacy_accepted = true),
  marketing_accepted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  cancelled_at timestamptz,
  last_checkin_at timestamptz,
  check (status <> 'cancelled' or admitted = 0)
);

create unique index registrations_unique_active_email_per_event
  on public.registrations (event_id, email)
  where status <> 'cancelled';

create unique index registrations_event_number_idx
  on public.registrations (event_id, registration_number);

create index registrations_event_created_idx
  on public.registrations (event_id, created_at desc);

create index registrations_group_idx
  on public.registrations (booking_group_id);

-- 5. Check-ins log
create table public.checkins (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete restrict,
  registration_id uuid not null references public.registrations(id) on delete restrict,
  operator_id uuid not null references auth.users(id) on delete restrict,
  quantity integer not null check (quantity between 1 and 2),
  created_at timestamptz not null default now()
);

create index checkins_event_idx on public.checkins (event_id, created_at desc);
create index checkins_registration_idx on public.checkins (registration_id);
create index checkins_operator_idx on public.checkins (operator_id);

-- 6. Audit logs
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  actor_email text not null default '',
  action text not null,
  event_id uuid references public.events(id) on delete set null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index audit_logs_recent_idx on public.audit_logs (created_at desc);
create index audit_logs_actor_idx on public.audit_logs (actor_id);
create index audit_logs_event_idx on public.audit_logs (event_id);

-- ----------------------------------------------------------------------------
-- Auth & Authorization helper functions (private schema)
-- ----------------------------------------------------------------------------
create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists(
    select 1
    from public.profiles
    where id = (select auth.uid())
      and active = true
      and role = 'admin'
  );
$$;

create or replace function private.has_event_access(
  p_event_id uuid,
  p_roles text[] default array['admin', 'coordinator', 'reception']
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists(
    select 1
    from public.profiles
    where id = (select auth.uid())
      and active = true
      and role = any(p_roles)
      and (role = 'admin' or p_event_id = any(event_ids))
  );
$$;

revoke all on function private.is_admin() from public, anon;
grant execute on function private.is_admin() to authenticated;

revoke all on function private.has_event_access(uuid, text[]) from public, anon;
grant execute on function private.has_event_access(uuid, text[]) to authenticated;

-- ----------------------------------------------------------------------------
-- Triggers: Sync public_events & defaults on events
-- ----------------------------------------------------------------------------
create or replace function private.prepare_event_defaults()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.slug is null or trim(new.slug) = '' then
      new.slug := private.tdn_slugify(new.name) || '-' || substr(new.id::text, 1, 6);
    end if;
    if new.abbreviation is null or trim(new.abbreviation) = '' or new.abbreviation = 'TDN' then
      new.abbreviation := private.tdn_abbreviation(new.name);
    end if;
    if new.created_by is null then
      new.created_by := (select auth.uid());
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger trg_events_prepare
before insert or update on public.events
for each row execute function private.prepare_event_defaults();

create or replace function private.sync_public_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('draft', 'archived') then
    delete from public.public_events where id = new.id;
  else
    insert into public.public_events (
      id, slug, name, city, location, maps_url, description, cover_image_url,
      starts_at, ends_at, opens_at, closes_at, timezone, status, capacity, reserved_people
    )
    values (
      new.id, new.slug, new.name, new.city, new.location, new.maps_url, new.description, new.cover_image_url,
      new.starts_at, new.ends_at, new.opens_at, new.closes_at, new.timezone, new.status, new.capacity, new.reserved_people
    )
    on conflict (id) do update set
      slug = excluded.slug,
      name = excluded.name,
      city = excluded.city,
      location = excluded.location,
      maps_url = excluded.maps_url,
      description = excluded.description,
      cover_image_url = excluded.cover_image_url,
      starts_at = excluded.starts_at,
      ends_at = excluded.ends_at,
      opens_at = excluded.opens_at,
      closes_at = excluded.closes_at,
      timezone = excluded.timezone,
      status = excluded.status,
      capacity = excluded.capacity,
      reserved_people = excluded.reserved_people;
  end if;
  return new;
end;
$$;

create trigger trg_events_sync_public
after insert or update on public.events
for each row execute function private.sync_public_event();

-- ----------------------------------------------------------------------------
-- Explicit table privileges + Row Level Security (RLS)
-- ----------------------------------------------------------------------------
revoke all on public.profiles, public.events, public.public_events, public.registrations, public.checkins, public.audit_logs from anon, authenticated;

grant select on public.public_events to anon, authenticated;
grant select on public.profiles, public.registrations, public.checkins, public.audit_logs to authenticated;
grant select, insert, update, delete on public.events to authenticated;

alter table public.profiles enable row level security;
alter table public.events enable row level security;
alter table public.public_events enable row level security;
alter table public.registrations enable row level security;
alter table public.checkins enable row level security;
alter table public.audit_logs enable row level security;

create policy "public_events_select_all"
  on public.public_events for select
  to anon, authenticated
  using (true);

create policy "profiles_select_own_or_admin"
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()) or private.is_admin());

create policy "events_select_staff"
  on public.events for select
  to authenticated
  using (private.has_event_access(id));

create policy "events_insert_admin"
  on public.events for insert
  to authenticated
  with check (private.is_admin());

create policy "events_update_admin"
  on public.events for update
  to authenticated
  using (private.is_admin())
  with check (private.is_admin());

create policy "events_delete_draft_admin"
  on public.events for delete
  to authenticated
  using (private.is_admin() and registration_count = 0);

create policy "registrations_select_managers"
  on public.registrations for select
  to authenticated
  using (private.has_event_access(event_id, array['admin', 'coordinator']));

create policy "checkins_select_managers"
  on public.checkins for select
  to authenticated
  using (private.has_event_access(event_id, array['admin', 'coordinator']));

create policy "audit_logs_select_admin"
  on public.audit_logs for select
  to authenticated
  using (private.is_admin());

-- ----------------------------------------------------------------------------
-- Transactional RPCs
-- ----------------------------------------------------------------------------

-- 1. Atomic MULTI-EVENT public registration
create or replace function public.register_for_events(
  p_event_ids uuid[],
  p_names text,
  p_email text,
  p_phone text,
  p_wedding_date date default null,
  p_city text default '',
  p_source text default '',
  p_comments text default '',
  p_party_size integer default 2,
  p_privacy_accepted boolean default false,
  p_marketing_accepted boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event_ids uuid[];
  v_event public.events;
  v_email text := lower(trim(coalesce(p_email, '')));
  v_names text := trim(coalesce(p_names, ''));
  v_phone text := trim(coalesce(p_phone, ''));
  v_city text := trim(coalesce(p_city, ''));
  v_source text := trim(coalesce(p_source, ''));
  v_comments text := trim(coalesce(p_comments, ''));
  v_group_id uuid := gen_random_uuid();
  v_ticket_num bigint;
  v_ticket_code text;
  v_access_token text;
  v_prefix text;
  v_bytes bytea;
  v_alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  v_reg public.registrations;
  v_results jsonb := '[]'::jsonb;
  v_i integer;
begin
  select array_agg(distinct eid order by eid)
  into v_event_ids
  from unnest(coalesce(p_event_ids, '{}'::uuid[])) as eid;

  if v_event_ids is null or cardinality(v_event_ids) = 0 then
    raise exception 'Debes seleccionar al menos una Tarde de Novios.' using errcode = 'P0001';
  end if;

  if cardinality(v_event_ids) > 10 then
    raise exception 'Puedes inscribirte hasta a 10 ediciones en una misma solicitud.' using errcode = 'P0001';
  end if;

  if not coalesce(p_privacy_accepted, false) then
    raise exception 'Debes aceptar el uso de datos para completar tu inscripción.' using errcode = 'P0001';
  end if;

  if p_party_size not between 1 and 2 then
    raise exception 'La cantidad de asistentes debe ser 1 o 2 personas.' using errcode = 'P0001';
  end if;

  if v_names = '' or v_email = '' or v_phone = '' or v_city = '' or v_source = '' then
    raise exception 'Por favor completa todos los campos obligatorios.' using errcode = 'P0001';
  end if;

  for v_event in
    select * from public.events
    where id = any(v_event_ids)
    order by id
    for update
  loop
    if v_event.status not in ('open', 'scheduled')
       or now() < v_event.opens_at
       or now() >= v_event.closes_at then
      raise exception 'Las inscripciones para "%" no están abiertas en este momento.', v_event.name
        using errcode = 'P0001';
    end if;

    if exists (
      select 1 from public.registrations r
      where r.event_id = v_event.id
        and r.email = v_email
        and r.status <> 'cancelled'
    ) then
      raise exception 'Ya existe una inscripción activa con este correo para "%". Puedes recuperar tu entrada.', v_event.name
        using errcode = 'P0001';
    end if;

    if v_event.reserved_people + p_party_size > v_event.capacity then
      raise exception 'No quedan cupos suficientes para "%".', v_event.name
        using errcode = 'P0001';
    end if;

    update public.events
    set
      reserved_people = reserved_people + p_party_size,
      registration_count = registration_count + 1,
      last_ticket_number = last_ticket_number + 1
    where id = v_event.id
    returning last_ticket_number into v_ticket_num;

    loop
      v_bytes := extensions.gen_random_bytes(4);
      v_prefix := '';
      for v_i in 0..3 loop
        v_prefix := v_prefix || substr(v_alphabet, (get_byte(v_bytes, v_i) % 32) + 1, 1);
      end loop;
      v_ticket_code := v_prefix || '-' || v_event.abbreviation || '-' || lpad((v_ticket_num % 1000)::text, 3, '0');
      exit when not exists (select 1 from public.registrations where ticket_code = v_ticket_code);
    end loop;

    v_access_token := encode(extensions.gen_random_bytes(24), 'hex');

    insert into public.registrations (
      booking_group_id, event_id, ticket_code, registration_number, access_token,
      names, email, phone, wedding_date, city, source, comments,
      party_size, privacy_accepted, marketing_accepted
    )
    values (
      v_group_id, v_event.id, v_ticket_code, v_ticket_num, v_access_token,
      v_names, v_email, v_phone, p_wedding_date, v_city, v_source, v_comments,
      p_party_size, true, coalesce(p_marketing_accepted, false)
    )
    returning * into v_reg;

    v_results := v_results || jsonb_build_object(
      'id', v_reg.id,
      'bookingGroupId', v_reg.booking_group_id,
      'ticketCode', v_reg.ticket_code,
      'accessToken', v_reg.access_token,
      'names', v_reg.names,
      'partySize', v_reg.party_size,
      'admitted', v_reg.admitted,
      'status', v_reg.status,
      'event', jsonb_build_object(
        'id', v_event.id,
        'name', v_event.name,
        'city', v_event.city,
        'location', v_event.location,
        'mapsUrl', v_event.maps_url,
        'startsAt', v_event.starts_at,
        'endsAt', v_event.ends_at,
        'timezone', v_event.timezone
      )
    );
  end loop;

  if jsonb_array_length(v_results) <> cardinality(v_event_ids) then
    raise exception 'Uno o más eventos seleccionados ya no existen.' using errcode = 'P0001';
  end if;

  return jsonb_build_object(
    'bookingGroupId', v_group_id,
    'tickets', v_results
  );
end;
$$;

revoke all on function public.register_for_events(uuid[], text, text, text, date, text, text, text, integer, boolean, boolean) from public;
grant execute on function public.register_for_events(uuid[], text, text, text, date, text, text, text, integer, boolean, boolean) to anon, authenticated;

-- 2. Public ticket bundle retrieval
create or replace function public.get_ticket_bundle(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_group_id uuid;
  v_tickets jsonb;
begin
  select r.booking_group_id into v_group_id
  from public.registrations r
  where r.access_token = trim(coalesce(p_token, ''))
    and r.status <> 'cancelled'
  limit 1;

  if v_group_id is null and trim(coalesce(p_token, '')) ~ '^[0-9a-fA-F-]{36}$' then
    select r.booking_group_id into v_group_id
    from public.registrations r
    where r.booking_group_id = trim(p_token)::uuid
      and r.status <> 'cancelled'
    limit 1;
  end if;

  if v_group_id is null then
    raise exception 'No encontramos entradas activas asociadas a este enlace.' using errcode = 'P0001';
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', r.id,
      'bookingGroupId', r.booking_group_id,
      'ticketCode', r.ticket_code,
      'accessToken', r.access_token,
      'names', r.names,
      'partySize', r.party_size,
      'admitted', r.admitted,
      'status', r.status,
      'event', jsonb_build_object(
        'id', e.id,
        'name', e.name,
        'city', e.city,
        'location', e.location,
        'mapsUrl', e.maps_url,
        'startsAt', e.starts_at,
        'endsAt', e.ends_at,
        'timezone', e.timezone
      )
    ) order by e.starts_at asc
  ), '[]'::jsonb)
  into v_tickets
  from public.registrations r
  join public.events e on e.id = r.event_id
  where r.booking_group_id = v_group_id
    and r.status <> 'cancelled';

  return jsonb_build_object(
    'bookingGroupId', v_group_id,
    'tickets', v_tickets
  );
end;
$$;

revoke all on function public.get_ticket_bundle(text) from public;
grant execute on function public.get_ticket_bundle(text) to anon, authenticated;

-- 3. Public recovery by email + last 4 digits of registered phone
create or replace function public.recover_my_tickets(
  p_email text,
  p_phone_last4 text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_last4 text := regexp_replace(coalesce(p_phone_last4, ''), '[^0-9]', '', 'g');
  v_tickets jsonb;
begin
  if v_email = '' or char_length(v_last4) <> 4 then
    raise exception 'Ingresa tu correo y los últimos 4 dígitos del teléfono registrado.' using errcode = 'P0001';
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', r.id,
      'bookingGroupId', r.booking_group_id,
      'ticketCode', r.ticket_code,
      'accessToken', r.access_token,
      'names', r.names,
      'partySize', r.party_size,
      'admitted', r.admitted,
      'status', r.status,
      'event', jsonb_build_object(
        'id', e.id,
        'name', e.name,
        'city', e.city,
        'location', e.location,
        'mapsUrl', e.maps_url,
        'startsAt', e.starts_at,
        'endsAt', e.ends_at,
        'timezone', e.timezone
      )
    ) order by e.starts_at asc
  ), '[]'::jsonb)
  into v_tickets
  from public.registrations r
  join public.events e on e.id = r.event_id
  where r.email = v_email
    and right(regexp_replace(r.phone, '[^0-9]', '', 'g'), 4) = v_last4
    and r.status <> 'cancelled'
    and e.status <> 'archived';

  if jsonb_array_length(v_tickets) = 0 then
    raise exception 'No encontramos inscripciones activas que coincidan con ese correo y teléfono.' using errcode = 'P0001';
  end if;

  return jsonb_build_object('tickets', v_tickets);
end;
$$;

revoke all on function public.recover_my_tickets(text, text) from public;
grant execute on function public.recover_my_tickets(text, text) to anon, authenticated;

-- 4. Staff: Lookup ticket for reception
create or replace function public.lookup_ticket_for_checkin(
  p_event_id uuid,
  p_query text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_q text := trim(coalesce(p_query, ''));
  v_reg public.registrations;
begin
  if not private.has_event_access(p_event_id) then
    raise exception 'No tienes permiso para acceder a recepción de este evento.' using errcode = 'P0001';
  end if;

  if v_q = '' then
    raise exception 'Ingresa un código QR, ID de entrada o correo.' using errcode = 'P0001';
  end if;

  select * into v_reg
  from public.registrations r
  where r.event_id = p_event_id
    and (
      r.ticket_code = upper(v_q)
      or r.access_token = v_q
      or (v_q like '%@%' and r.email = lower(v_q) and r.status <> 'cancelled')
    )
  order by r.created_at desc
  limit 1;

  if not found then
    raise exception 'Entrada no encontrada para esta edición.' using errcode = 'P0001';
  end if;

  return jsonb_build_object(
    'id', v_reg.id,
    'eventId', v_reg.event_id,
    'ticketCode', v_reg.ticket_code,
    'names', v_reg.names,
    'partySize', v_reg.party_size,
    'admitted', v_reg.admitted,
    'status', v_reg.status
  );
end;
$$;

revoke all on function public.lookup_ticket_for_checkin(uuid, text) from public, anon;
grant execute on function public.lookup_ticket_for_checkin(uuid, text) to authenticated;

-- 5. Staff: Atomic Check-in
create or replace function public.perform_checkin(
  p_event_id uuid,
  p_registration_id uuid,
  p_quantity integer,
  p_expected_admitted integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
  v_reg public.registrations;
  v_actor_email text;
  v_uid uuid := (select auth.uid());
begin
  if not private.has_event_access(p_event_id) then
    raise exception 'No tienes permiso para registrar ingresos en este evento.' using errcode = 'P0001';
  end if;

  if p_quantity not between 1 and 2 then
    raise exception 'Cantidad de ingreso inválida.' using errcode = 'P0001';
  end if;

  select * into v_event from public.events where id = p_event_id for update;
  if not found or v_event.status in ('draft', 'archived') then
    raise exception 'Este evento no admite ingresos.' using errcode = 'P0001';
  end if;

  select * into v_reg
  from public.registrations
  where id = p_registration_id and event_id = p_event_id
  for update;

  if not found or v_reg.status = 'cancelled' then
    raise exception 'La inscripción no existe o fue cancelada.' using errcode = 'P0001';
  end if;

  if v_reg.admitted <> p_expected_admitted then
    raise exception 'Esta entrada acaba de actualizarse en otro dispositivo. Vuelve a consultarla.' using errcode = 'P0001';
  end if;

  if v_reg.admitted + p_quantity > v_reg.party_size then
    raise exception 'Esta entrada ya completó todos sus ingresos.' using errcode = 'P0001';
  end if;

  update public.registrations
  set
    admitted = admitted + p_quantity,
    last_checkin_at = now(),
    updated_at = now()
  where id = v_reg.id
  returning * into v_reg;

  update public.events
  set admitted_people = admitted_people + p_quantity
  where id = v_event.id;

  insert into public.checkins (event_id, registration_id, operator_id, quantity)
  values (v_event.id, v_reg.id, v_uid, p_quantity);

  select email into v_actor_email from public.profiles where id = v_uid;
  insert into public.audit_logs (actor_id, actor_email, action, event_id, details)
  values (
    v_uid,
    coalesce(v_actor_email, ''),
    'registration.checkin',
    v_event.id,
    jsonb_build_object('ticketCode', v_reg.ticket_code, 'names', v_reg.names, 'quantity', p_quantity)
  );

  return jsonb_build_object(
    'id', v_reg.id,
    'names', v_reg.names,
    'ticketCode', v_reg.ticket_code,
    'partySize', v_reg.party_size,
    'admitted', v_reg.admitted,
    'remaining', v_reg.party_size - v_reg.admitted
  );
end;
$$;

revoke all on function public.perform_checkin(uuid, uuid, integer, integer) from public, anon;
grant execute on function public.perform_checkin(uuid, uuid, integer, integer) to authenticated;

-- 6. Staff: Cancel registration
create or replace function public.cancel_registration(p_registration_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reg public.registrations;
  v_actor_email text;
  v_uid uuid := (select auth.uid());
begin
  select * into v_reg from public.registrations where id = p_registration_id for update;
  if not found then
    raise exception 'Inscripción no encontrada.' using errcode = 'P0001';
  end if;

  if not private.has_event_access(v_reg.event_id, array['admin', 'coordinator']) then
    raise exception 'No tienes permiso para cancelar inscripciones.' using errcode = 'P0001';
  end if;

  if v_reg.status = 'cancelled' then
    return jsonb_build_object('ok', true);
  end if;

  if v_reg.admitted > 0 then
    raise exception 'No se puede cancelar una inscripción que ya registró ingresos.' using errcode = 'P0001';
  end if;

  perform 1 from public.events where id = v_reg.event_id for update;

  update public.registrations
  set status = 'cancelled', cancelled_at = now(), updated_at = now()
  where id = v_reg.id;

  update public.events
  set
    reserved_people = greatest(0, reserved_people - v_reg.party_size),
    registration_count = greatest(0, registration_count - 1)
  where id = v_reg.event_id;

  select email into v_actor_email from public.profiles where id = v_uid;
  insert into public.audit_logs (actor_id, actor_email, action, event_id, details)
  values (
    v_uid,
    coalesce(v_actor_email, ''),
    'registration.cancelled',
    v_reg.event_id,
    jsonb_build_object('ticketCode', v_reg.ticket_code, 'names', v_reg.names)
  );

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.cancel_registration(uuid) from public, anon;
grant execute on function public.cancel_registration(uuid) to authenticated;

-- 7. Staff: Update registration details
create or replace function public.update_registration_details(
  p_registration_id uuid,
  p_names text,
  p_phone text,
  p_comments text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reg public.registrations;
  v_actor_email text;
  v_uid uuid := (select auth.uid());
begin
  select * into v_reg from public.registrations where id = p_registration_id for update;
  if not found then
    raise exception 'Inscripción no encontrada.' using errcode = 'P0001';
  end if;

  if not private.has_event_access(v_reg.event_id, array['admin', 'coordinator']) then
    raise exception 'No tienes permiso para editar inscripciones.' using errcode = 'P0001';
  end if;

  update public.registrations
  set
    names = trim(p_names),
    phone = trim(p_phone),
    comments = trim(coalesce(p_comments, '')),
    updated_at = now()
  where id = v_reg.id
  returning * into v_reg;

  select email into v_actor_email from public.profiles where id = v_uid;
  insert into public.audit_logs (actor_id, actor_email, action, event_id, details)
  values (
    v_uid,
    coalesce(v_actor_email, ''),
    'registration.edited',
    v_reg.event_id,
    jsonb_build_object('ticketCode', v_reg.ticket_code, 'names', v_reg.names)
  );

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.update_registration_details(uuid, text, text, text) from public, anon;
grant execute on function public.update_registration_details(uuid, text, text, text) to authenticated;

-- 8. Staff: Bootstrap first admin (only succeeds when ZERO admins exist)
create or replace function public.bootstrap_first_admin(p_full_name text default 'Administrador')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text;
begin
  if v_uid is null then
    raise exception 'Debes iniciar sesión primero.' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('tdn-bootstrap-admin', 0));

  if exists (select 1 from public.profiles where role = 'admin' and active = true) then
    raise exception 'Ya existe un administrador configurado en el sistema.' using errcode = 'P0001';
  end if;

  select email into v_email from auth.users where id = v_uid;

  insert into public.profiles (id, email, full_name, role, active)
  values (v_uid, lower(v_email), coalesce(nullif(trim(p_full_name), ''), 'Administrador'), 'admin', true)
  on conflict (id) do update set role = 'admin', active = true, updated_at = now();

  insert into public.audit_logs (actor_id, actor_email, action, details)
  values (v_uid, lower(v_email), 'system.bootstrap_admin', jsonb_build_object('email', lower(v_email)));

  return jsonb_build_object('ok', true, 'email', lower(v_email));
end;
$$;

revoke all on function public.bootstrap_first_admin(text) from public, anon;
grant execute on function public.bootstrap_first_admin(text) to authenticated;

-- 9. Staff: Manage team member permissions
create or replace function public.upsert_team_member(
  p_email text,
  p_full_name text,
  p_role text,
  p_active boolean,
  p_event_ids uuid[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target_id uuid;
  v_actor_email text;
  v_uid uuid := (select auth.uid());
  v_email text := lower(trim(coalesce(p_email, '')));
begin
  if not private.is_admin() then
    raise exception 'Solo un administrador puede gestionar el equipo.' using errcode = 'P0001';
  end if;

  if p_role not in ('admin', 'coordinator', 'reception') then
    raise exception 'Rol inválido.' using errcode = 'P0001';
  end if;

  select id into v_target_id from auth.users where lower(email) = v_email;
  if v_target_id is null then
    raise exception 'Esa cuenta aún no existe en Supabase Auth. Invítala primero desde Authentication > Users.' using errcode = 'P0001';
  end if;

  if v_target_id = v_uid then
    raise exception 'No puedes modificar tus propios permisos.' using errcode = 'P0001';
  end if;

  insert into public.profiles (id, email, full_name, role, active, event_ids)
  values (v_target_id, v_email, trim(coalesce(p_full_name, '')), p_role, p_active, coalesce(p_event_ids, '{}'))
  on conflict (id) do update set
    full_name = excluded.full_name,
    role = excluded.role,
    active = excluded.active,
    event_ids = excluded.event_ids,
    updated_at = now();

  select email into v_actor_email from public.profiles where id = v_uid;
  insert into public.audit_logs (actor_id, actor_email, action, details)
  values (
    v_uid,
    coalesce(v_actor_email, ''),
    'team.updated',
    jsonb_build_object('targetEmail', v_email, 'role', p_role, 'active', p_active)
  );

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.upsert_team_member(text, text, text, boolean, uuid[]) from public, anon;
grant execute on function public.upsert_team_member(text, text, text, boolean, uuid[]) to authenticated;

-- ----------------------------------------------------------------------------
-- Realtime publication
-- ----------------------------------------------------------------------------
alter publication supabase_realtime add table public.public_events;
alter publication supabase_realtime add table public.events;
alter publication supabase_realtime add table public.registrations;

-- ----------------------------------------------------------------------------
-- Storage bucket for event cover images
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('event-covers', 'event-covers', true)
on conflict (id) do nothing;

create policy "event_covers_public_read"
  on storage.objects for select
  to public
  using (bucket_id = 'event-covers');

create policy "event_covers_admin_upload"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'event-covers' and private.is_admin());

create policy "event_covers_admin_update"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'event-covers' and private.is_admin())
  with check (bucket_id = 'event-covers' and private.is_admin());

create policy "event_covers_admin_delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'event-covers' and private.is_admin());
