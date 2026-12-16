-- ============================================================================
-- Tardes de Novios v2 · Eliminación definitiva de fichas de inscripción
-- ============================================================================

create or replace function public.delete_registration(p_registration_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reg public.registrations;
  v_new_reserved integer;
  v_new_admitted integer;
  v_actor_email text;
  v_uid uuid := (select auth.uid());
begin
  select * into v_reg
  from public.registrations
  where id = p_registration_id
  for update;

  if not found then
    raise exception 'Inscripción no encontrada.' using errcode = 'P0001';
  end if;

  if not private.has_event_access(v_reg.event_id, array['admin', 'coordinator']) then
    raise exception 'No tienes permiso para eliminar fichas de inscripción.' using errcode = 'P0001';
  end if;

  -- Lock parent event row to update counters atomically
  perform 1 from public.events where id = v_reg.event_id for update;

  -- Remove any check-in logs tied to this registration first
  delete from public.checkins where registration_id = v_reg.id;

  -- Permanently delete the registration record
  delete from public.registrations where id = v_reg.id;

  -- Release reserved/admitted counters only if registration was still active
  if v_reg.status <> 'cancelled' then
    update public.events
    set
      reserved_people = greatest(0, reserved_people - v_reg.party_size),
      admitted_people = least(
        greatest(0, reserved_people - v_reg.party_size),
        greatest(0, admitted_people - v_reg.admitted)
      ),
      registration_count = greatest(0, registration_count - 1)
    where id = v_reg.event_id;
  end if;

  select email into v_actor_email from public.profiles where id = v_uid;
  insert into public.audit_logs (actor_id, actor_email, action, event_id, details)
  values (
    v_uid,
    coalesce(v_actor_email, ''),
    'registration.deleted',
    v_reg.event_id,
    jsonb_build_object(
      'ticketCode', v_reg.ticket_code,
      'names', v_reg.names,
      'email', v_reg.email,
      'wasStatus', v_reg.status
    )
  );

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.delete_registration(uuid) from public, anon;
grant execute on function public.delete_registration(uuid) to authenticated;
