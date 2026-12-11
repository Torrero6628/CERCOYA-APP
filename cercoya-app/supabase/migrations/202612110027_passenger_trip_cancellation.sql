-- TAXIYA-APP: allow passengers to cancel only while a trip is still waiting for a driver.
-- The trip row lock serializes cancellation against driver acceptance.
create or replace function public.cancel_my_trip_request(p_trip_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_passenger uuid := auth.uid();
begin
  if current_passenger is null then
    raise exception 'Authentication required';
  end if;

  perform 1
    from public.trips t
   where t.id = p_trip_id
     and t.passenger_id = current_passenger
     and t.status = 'requested'
     and t.assigned_driver_id is null
     and t.assigned_vehicle_id is null
   for update;

  if not found then
    return false;
  end if;

  update public.trips
     set status = 'cancelled',
         cancelled_at = now(),
         updated_at = now()
   where id = p_trip_id
     and passenger_id = current_passenger
     and status = 'requested'
     and assigned_driver_id is null
     and assigned_vehicle_id is null;

  return found;
end;
$$;

revoke all on function public.cancel_my_trip_request(uuid) from public, anon;
grant execute on function public.cancel_my_trip_request(uuid) to authenticated;

comment on function public.cancel_my_trip_request(uuid) is
  'Passenger may cancel only their own unassigned requested trip; row locking prevents a race with driver acceptance.';
