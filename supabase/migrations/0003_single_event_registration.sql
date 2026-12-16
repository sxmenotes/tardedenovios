-- ============================================================================
-- Tardes de Novios v2 · Restricción estricta a 1 solo evento por inscripción
-- ============================================================================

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
  v_i integer;
begin
  select array_agg(distinct eid)
  into v_event_ids
  from unnest(coalesce(p_event_ids, '{}'::uuid[])) as eid;

  if v_event_ids is null or cardinality(v_event_ids) = 0 then
    raise exception 'Debes seleccionar una Tarde de Novios.' using errcode = 'P0001';
  end if;

  if cardinality(v_event_ids) > 1 then
    raise exception 'Cada inscripción es individual por edición. Por favor inscríbete de una Tarde de Novios a la vez.'
      using errcode = 'P0001';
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

  select * into v_event
  from public.events
  where id = v_event_ids[1]
  for update;

  if not found then
    raise exception 'El evento seleccionado ya no existe.' using errcode = 'P0001';
  end if;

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

  return jsonb_build_object(
    'bookingGroupId', v_group_id,
    'tickets', jsonb_build_array(
      jsonb_build_object(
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
      )
    )
  );
end;
$$;

revoke all on function public.register_for_events(uuid[], text, text, text, date, text, text, text, integer, boolean, boolean) from public;
grant execute on function public.register_for_events(uuid[], text, text, text, date, text, text, text, integer, boolean, boolean) to anon, authenticated;
