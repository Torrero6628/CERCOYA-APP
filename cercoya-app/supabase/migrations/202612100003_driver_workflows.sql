-- TAXIYA.ES secure driver actions.
-- These RPCs keep vehicle availability and trip status changes out of client-side table writes.

create or replace function public.set_vehicle_availability(
  p_vehicle_id uuid,
  p_is_available boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  update public.vehicles as v
  set
    is_available = p_is_available,
    updated_at = now()
  from public.profiles as p
  where v.id = p_vehicle_id
    and v.driver_id = auth.uid()
    and p.id = auth.uid()
    and p.role = 'driver'
    and (p_is_available = false or v.verification_status = 'approved');

  return found;
end;
$$;

create or replace function public.update_driver_trip_status(
  p_trip_id uuid,
  p_new_status text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if p_new_status not in ('driver_arriving', 'in_progress', 'completed') then
    raise exception 'Invalid trip status transition';
  end if;

  update public.trips as t
  set
    status = p_new_status,
    updated_at = now(),
    completed_at = case
      when p_new_status = 'completed' then now()
      else t.completed_at
    end
  from public.profiles as p
  where t.id = p_trip_id
    and t.assigned_driver_id = auth.uid()
    and p.id = auth.uid()
    and p.role = 'driver'
    and (
      (t.status = 'accepted' and p_new_status = 'driver_arriving')
      or (t.status = 'driver_arriving' and p_new_status = 'in_progress')
      or (t.status = 'in_progress' and p_new_status = 'completed')
    );

  return found;
end;
$$;

revoke all on function public.set_vehicle_availability(uuid, boolean) from public;
revoke all on function public.update_driver_trip_status(uuid, text) from public;
grant execute on function public.set_vehicle_availability(uuid, boolean) to authenticated;
grant execute on function public.update_driver_trip_status(uuid, text) to authenticated;

comment on function public.set_vehicle_availability(uuid, boolean) is
  'Allows a driver to change availability only for their own vehicle; going online requires approved verification.';
comment on function public.update_driver_trip_status(uuid, text) is
  'Allows only the assigned driver to advance a trip through the permitted lifecycle.';
