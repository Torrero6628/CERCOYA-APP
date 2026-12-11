-- TAXIYA.ES live driver locations and proximity matching foundation.
-- Drivers can publish only their own approved, online vehicle location.
-- Candidate lookup is restricted to the trusted service role; it does not expose
-- driver coordinates to passengers or automatically assign a trip.

create table if not exists public.vehicle_locations (
  vehicle_id uuid primary key references public.vehicles (id) on delete cascade,
  driver_id uuid not null references public.profiles (id) on delete cascade,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  updated_at timestamptz not null default now()
);

create index if not exists vehicle_locations_driver_updated_idx
  on public.vehicle_locations (driver_id, updated_at desc);

alter table public.vehicle_locations enable row level security;

revoke all on public.vehicle_locations from anon, authenticated;
grant select, insert, update, delete on public.vehicle_locations to service_role;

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
    and v.is_available = true
  on conflict (vehicle_id) do update
    set driver_id = excluded.driver_id,
        latitude = excluded.latitude,
        longitude = excluded.longitude,
        updated_at = now();

  return found;
end;
$$;

revoke all on function public.update_my_vehicle_location(uuid, double precision, double precision) from public;
grant execute on function public.update_my_vehicle_location(uuid, double precision, double precision) to authenticated;

create or replace function public.find_nearest_available_drivers(
  p_trip_id uuid,
  p_radius_meters integer default 15000,
  p_location_max_age_seconds integer default 120
)
returns table (
  driver_id uuid,
  vehicle_id uuid,
  distance_meters double precision,
  location_updated_at timestamptz
)
language sql
security definer
set search_path = ''
stable
as $$
  select
    v.driver_id,
    v.id,
    6371000 * 2 * asin(sqrt(
      power(sin(radians((l.latitude - t.pickup_latitude) / 2)), 2)
      + cos(radians(t.pickup_latitude)) * cos(radians(l.latitude))
      * power(sin(radians((l.longitude - t.pickup_longitude) / 2)), 2)
    )) as distance_meters,
    l.updated_at
  from public.trips t
  join public.vehicles v
    on v.service_type = t.service_type
   and v.verification_status = 'approved'
   and v.is_available = true
  join public.profiles p
    on p.id = v.driver_id
   and p.role = 'driver'
  join public.vehicle_locations l
    on l.vehicle_id = v.id
   and l.driver_id = v.driver_id
  where t.id = p_trip_id
    and t.status = 'requested'
    and t.assigned_driver_id is null
    and t.pickup_latitude is not null
    and t.pickup_longitude is not null
    and l.updated_at >= now() - make_interval(secs => greatest(p_location_max_age_seconds, 1))
    and p_radius_meters between 1 and 100000
    and 6371000 * 2 * asin(sqrt(
      power(sin(radians((l.latitude - t.pickup_latitude) / 2)), 2)
      + cos(radians(t.pickup_latitude)) * cos(radians(l.latitude))
      * power(sin(radians((l.longitude - t.pickup_longitude) / 2)), 2)
    )) <= p_radius_meters
  order by distance_meters asc, l.updated_at desc
  limit 20;
$$;

revoke all on function public.find_nearest_available_drivers(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.find_nearest_available_drivers(uuid, integer, integer) to service_role;

comment on table public.vehicle_locations is
  'Latest GPS position for an approved online TAXIYA vehicle; coordinates are not readable by passenger sessions.';
comment on function public.update_my_vehicle_location(uuid, double precision, double precision) is
  'Allows an authenticated driver to update the GPS position of their own approved online vehicle.';
comment on function public.find_nearest_available_drivers(uuid, integer, integer) is
  'Trusted backend lookup of up to 20 fresh, compatible online vehicles ordered by Haversine distance to an unassigned trip pickup.';
