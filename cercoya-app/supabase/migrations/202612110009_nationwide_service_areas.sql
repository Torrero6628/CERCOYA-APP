-- TAXIYA-APP nationwide geographic foundation.
-- No Costa Blanca or single-city restriction: records can cover any Spanish province.
-- Service-area fields document each operator's actual authorization; they do not
-- grant nationwide operating rights or bypass Taxi/VTC licensing requirements.

alter table public.profiles
  add column if not exists province text,
  add column if not exists autonomous_community text,
  add column if not exists postal_code text;

alter table public.vehicles
  add column if not exists service_area text,
  add column if not exists service_province text,
  add column if not exists service_autonomous_community text;

create index if not exists profiles_province_idx
  on public.profiles (province)
  where province is not null;

create index if not exists vehicles_service_area_idx
  on public.vehicles (service_autonomous_community, service_province, service_area)
  where verification_status = 'approved';

-- Nationwide dispatch lookup: coordinate indexes support bounding-box filtering
-- as the registered fleet grows; fresh-location filtering remains explicit.
create index if not exists vehicle_locations_lat_lon_idx
  on public.vehicle_locations (latitude, longitude, updated_at desc);

create index if not exists trips_requested_pickup_coordinates_idx
  on public.trips (pickup_latitude, pickup_longitude, requested_at)
  where status = 'requested'
    and pickup_latitude is not null
    and pickup_longitude is not null;

comment on column public.vehicles.service_area is
  'Declared operating area under the vehicle authorization; must be checked before approval. Not an automatic nationwide permit.';
comment on column public.vehicles.service_province is
  'Province in which this vehicle is authorized to operate, subject to the actual permit.';
comment on column public.vehicles.service_autonomous_community is
  'Autonomous community associated with the vehicle authorization; does not replace permit verification.';
comment on table public.vehicle_locations is
  'Nationwide live GPS positions. Dispatch must match only currently approved vehicles with fresh locations and legally valid operating areas.';
