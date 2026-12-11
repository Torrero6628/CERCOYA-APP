-- TAXIYA-APP: nationwide GPS dispatch with a strict licensed-province match.
-- A request is auto-assigned only when it has pickup coordinates AND a province,
-- and the approved vehicle's verified operating province matches that pickup.
-- This deliberately avoids treating an app-wide map as nationwide licensing.

alter table public.trips
  add column if not exists pickup_province text,
  add column if not exists pickup_autonomous_community text;

create index if not exists trips_requested_province_idx
  on public.trips (pickup_province, service_type, requested_at)
  where status = 'requested';

create or replace function public.dispatch_waiting_trips()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  trip_row record;
  vehicle_row record;
  assigned_count integer := 0;
begin
  -- One dispatcher transaction at a time; row locks protect each assignment.
  perform pg_advisory_xact_lock(7242026, 41004);

  for trip_row in
    select t.id, t.service_type, t.pickup_latitude, t.pickup_longitude, t.pickup_province
      from public.trips t
     where t.status = 'requested'
       and t.assigned_driver_id is null
       and t.assigned_vehicle_id is null
       and t.pickup_latitude is not null
       and t.pickup_longitude is not null
       and nullif(trim(t.pickup_province), '') is not null
     order by t.requested_at asc, t.created_at asc
     for update of t skip locked
  loop
    select v.id, v.driver_id
      into vehicle_row
      from public.vehicles v
      join public.profiles p on p.id = v.driver_id
      join public.vehicle_locations l
        on l.vehicle_id = v.id and l.driver_id = v.driver_id
     where v.service_type = trip_row.service_type
       and v.verification_status = 'approved'
       and v.is_online = true
       and v.is_available = true
       and v.service_province is not null
       and lower(trim(v.service_province)) = lower(trim(trip_row.pickup_province))
       and p.role = 'driver'
       and l.updated_at >= now() - interval '120 seconds'
       and not exists (
         select 1 from public.trips active
          where active.assigned_driver_id = v.driver_id
            and active.status in ('accepted', 'driver_arriving', 'in_progress')
       )
       and not exists (
         select 1 from public.trips active
          where active.assigned_vehicle_id = v.id
            and active.status in ('accepted', 'driver_arriving', 'in_progress')
       )
       and 6371000 * 2 * asin(sqrt(
         power(sin(radians((l.latitude - trip_row.pickup_latitude) / 2)), 2)
         + cos(radians(trip_row.pickup_latitude)) * cos(radians(l.latitude))
         * power(sin(radians((l.longitude - trip_row.pickup_longitude) / 2)), 2)
       )) <= 25000
     order by
       6371000 * 2 * asin(sqrt(
         power(sin(radians((l.latitude - trip_row.pickup_latitude) / 2)), 2)
         + cos(radians(trip_row.pickup_latitude)) * cos(radians(l.latitude))
         * power(sin(radians((l.longitude - trip_row.pickup_longitude) / 2)), 2)
       )) asc,
       l.updated_at desc
     limit 1
     for update of p, v skip locked;

    if not found then
      continue;
    end if;

    update public.trips
       set assigned_driver_id = vehicle_row.driver_id,
           assigned_vehicle_id = vehicle_row.id,
           status = 'accepted',
           accepted_at = now(),
           updated_at = now()
     where id = trip_row.id
       and status = 'requested'
       and assigned_driver_id is null
       and assigned_vehicle_id is null;

    if found then
      update public.vehicles
         set is_available = false,
             updated_at = now()
       where id = vehicle_row.id
         and is_available = true;
      if found then
        assigned_count := assigned_count + 1;
      else
        raise exception 'Vehicle availability changed during dispatch';
      end if;
    end if;
  end loop;

  return assigned_count;
end;
$$;

revoke all on function public.dispatch_waiting_trips() from public, anon, authenticated;
grant execute on function public.dispatch_waiting_trips() to service_role;

comment on column public.trips.pickup_province is
  'Normalized Spanish province for pickup; required for automatic dispatch so vehicle operating province can be checked.';
comment on column public.trips.pickup_autonomous_community is
  'Autonomous community of pickup, retained for nationwide service-area validation and reporting.';
comment on function public.dispatch_waiting_trips() is
  'Nationwide nearest-driver dispatch: requires fresh GPS, pickup coordinates, exact matching approved vehicle service province, compatible Taxi/VTC, and no active driver/vehicle trip. Radius 25 km.';


-- Drivers publish their own live position while online. Each accepted position
-- immediately retries the queue so a newly visible nearby car can be matched.
create or replace function public.update_my_vehicle_location(
  p_vehicle_id uuid,
  p_latitude double precision,
  p_longitude double precision
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_driver uuid := auth.uid();
  location_saved boolean := false;
begin
  if current_driver is null then
    raise exception 'Authentication required';
  end if;
  if p_latitude is null or p_latitude not between -90 and 90
     or p_longitude is null or p_longitude not between -180 and 180 then
    raise exception 'Invalid coordinates';
  end if;

  insert into public.vehicle_locations (vehicle_id, driver_id, latitude, longitude, updated_at)
  select v.id, current_driver, p_latitude, p_longitude, now()
    from public.vehicles v
    join public.profiles p on p.id = v.driver_id
   where v.id = p_vehicle_id
     and v.driver_id = current_driver
     and p.role = 'driver'
     and v.verification_status = 'approved'
     and v.is_online = true
  on conflict (vehicle_id) do update
    set driver_id = excluded.driver_id,
        latitude = excluded.latitude,
        longitude = excluded.longitude,
        updated_at = now();

  location_saved := found;
  if location_saved then
    perform public.dispatch_waiting_trips();
  end if;
  return location_saved;
end;
$$;

revoke all on function public.update_my_vehicle_location(uuid, double precision, double precision) from public, anon;
grant execute on function public.update_my_vehicle_location(uuid, double precision, double precision) to authenticated;
