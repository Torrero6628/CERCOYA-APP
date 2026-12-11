-- TAXIYA.ES: preserve vehicle assignment during manual driver acceptance.
-- This keeps the vehicle linked to the trip so completion can release it
-- and dispatch the next waiting request. Uses the same transaction lock as
-- automatic dispatch to prevent a manual/automatic assignment race.

create or replace function public.accept_trip_request(
  p_trip_id uuid,
  p_vehicle_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  selected_vehicle public.vehicles%rowtype;
  selected_trip public.trips%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  -- Serialize manual acceptance with automatic dispatch.
  perform pg_advisory_xact_lock(7242026, 41004);

  perform 1
    from public.profiles p
   where p.id = auth.uid()
     and p.role = 'driver'
   for update;
  if not found then
    raise exception 'Driver profile required';
  end if;

  select v.*
    into selected_vehicle
    from public.vehicles v
   where v.id = p_vehicle_id
     and v.driver_id = auth.uid()
     and v.verification_status = 'approved'
     and v.is_online = true
     and v.is_available = true
   for update of v;
  if not found then
    raise exception 'Vehicle is not approved, online or available';
  end if;

  if exists (
    select 1
      from public.trips active
     where active.assigned_driver_id = auth.uid()
       and active.status in ('accepted', 'driver_arriving', 'in_progress')
  ) then
    raise exception 'Driver already has an active trip';
  end if;

  select t.*
    into selected_trip
    from public.trips t
   where t.id = p_trip_id
     and t.status = 'requested'
     and t.assigned_driver_id is null
     and t.assigned_vehicle_id is null
     and t.service_type = selected_vehicle.service_type
   for update;
  if not found then
    raise exception 'Trip request is no longer available for this vehicle';
  end if;

  update public.trips
     set assigned_driver_id = auth.uid(),
         assigned_vehicle_id = selected_vehicle.id,
         status = 'accepted',
         accepted_at = now(),
         updated_at = now()
   where id = p_trip_id
     and status = 'requested'
     and assigned_driver_id is null
     and assigned_vehicle_id is null;
  if not found then
    raise exception 'Trip request was already accepted';
  end if;

  update public.vehicles
     set is_available = false,
         updated_at = now()
   where id = selected_vehicle.id
     and driver_id = auth.uid();

  return true;
end;
$$;

revoke all on function public.accept_trip_request(uuid, uuid) from public;
grant execute on function public.accept_trip_request(uuid, uuid) to authenticated;

comment on function public.accept_trip_request(uuid, uuid) is
  'Atomically accepts a compatible request, stores both driver and vehicle assignment, and prevents races with automatic dispatch.';
