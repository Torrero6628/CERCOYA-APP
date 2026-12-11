-- TAXIYA-APP: manual acceptance must enforce fresh GPS proximity too.
-- A passenger-provided province is not proof of pickup location. Require the
-- approved vehicle's own recent GPS position to be within dispatch radius.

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
  vehicle_latitude double precision;
  vehicle_longitude double precision;
  distance_meters double precision;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  perform 1
    from public.profiles p
   where p.id = auth.uid()
     and p.role = 'driver'
   for update;
  if not found then
    raise exception 'Driver profile required';
  end if;

  if exists (
    select 1
      from public.trips active
     where active.assigned_driver_id = auth.uid()
       and active.status in ('accepted', 'driver_arriving', 'in_progress')
  ) then
    raise exception 'Driver already has an active trip';
  end if;

  -- Match the dispatcher lock order: trip first, then vehicle.
  -- This avoids a trip/vehicle row-lock inversion during concurrent dispatch.
  select t.*
    into selected_trip
    from public.trips t
   where t.id = p_trip_id
     and t.status = 'requested'
     and t.assigned_driver_id is null
     and t.assigned_vehicle_id is null
   for update;

  if not found then
    raise exception 'Trip request is no longer available';
  end if;

  select v.*
    into selected_vehicle
    from public.vehicles v
   where v.id = p_vehicle_id
     and v.driver_id = auth.uid()
     and v.verification_status = 'approved'
     and v.is_online = true
     and v.is_available = true
     and v.service_type = selected_trip.service_type
   for update;

  if not found then
    raise exception 'Vehicle is not approved, online, available or compatible with this trip';
  end if;

  if selected_vehicle.service_province is null
     or selected_trip.pickup_province is null
     or lower(btrim(selected_vehicle.service_province)) <> lower(btrim(selected_trip.pickup_province)) then
    raise exception 'Vehicle is not authorized for the pickup province';
  end if;

  if selected_trip.pickup_latitude is null or selected_trip.pickup_longitude is null then
    raise exception 'Trip pickup GPS coordinates are required';
  end if;

  select l.latitude, l.longitude
    into vehicle_latitude, vehicle_longitude
    from public.vehicle_locations l
   where l.vehicle_id = selected_vehicle.id
     and l.driver_id = auth.uid()
     and l.updated_at >= now() - interval '120 seconds'
   for update;

  if not found then
    raise exception 'A fresh driver GPS position is required to accept this trip';
  end if;

  distance_meters := 6371000 * 2 * asin(sqrt(
    power(sin(radians((vehicle_latitude - selected_trip.pickup_latitude) / 2)), 2)
    + cos(radians(selected_trip.pickup_latitude)) * cos(radians(vehicle_latitude))
    * power(sin(radians((vehicle_longitude - selected_trip.pickup_longitude) / 2)), 2)
  ));

  if distance_meters > 25000 then
    raise exception 'Pickup is outside the 25 km acceptance radius';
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

  if not found then
    raise exception 'Vehicle availability changed; retry the request';
  end if;

  return true;
end;
$$;

revoke all on function public.accept_trip_request(uuid, uuid) from public, anon;
grant execute on function public.accept_trip_request(uuid, uuid) to authenticated;

comment on function public.accept_trip_request(uuid, uuid) is
  'Atomically accepts only a compatible approved vehicle with verified province, fresh GPS within 25 km, and no active driver trip.';
