-- Restrict live GPS writes to TAXIYA's current mainland launch territory.
-- Remove driver location data promptly when a vehicle goes offline or a trip ends.
create or replace function public.set_vehicle_availability(
  p_vehicle_id uuid,
  p_is_available boolean
)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  changed boolean;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  update public.vehicles v
     set is_available = p_is_available,
         is_online = p_is_available,
         updated_at = now()
   where v.id = p_vehicle_id
     and v.driver_id = auth.uid()
     and v.verification_status = 'approved'
     and (
       p_is_available = false
       or not exists (
         select 1
           from public.trips active_trip
          where active_trip.assigned_driver_id = auth.uid()
            and active_trip.status in ('accepted', 'driver_arriving', 'in_progress')
       )
     );

  changed := found;

  if changed and not p_is_available then
    delete from public.vehicle_locations
     where vehicle_id = p_vehicle_id
       and driver_id = auth.uid();
  end if;

  return changed;
end;
$function$;

create or replace function public.update_my_vehicle_location(
  p_vehicle_id uuid,
  p_latitude double precision,
  p_longitude double precision
)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  current_driver uuid := auth.uid();
  location_saved boolean := false;
begin
  if current_driver is null then
    raise exception 'Authentication required';
  end if;

  if p_latitude is null or p_latitude not between 35 and 44
     or p_longitude is null or p_longitude not between -10 and 5 then
    raise exception 'GPS coordinates are outside TAXIYA launch territory';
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
$function$;

create or replace function public.update_driver_trip_location(
  p_trip_id uuid,
  p_latitude double precision,
  p_longitude double precision
)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if auth.uid() is null
     or p_latitude is null or p_longitude is null
     or p_latitude < 35 or p_latitude > 44
     or p_longitude < -10 or p_longitude > 5 then
    return false;
  end if;

  update public.trips
     set driver_latitude = p_latitude,
         driver_longitude = p_longitude,
         driver_location_updated_at = now()
   where id = p_trip_id
     and assigned_driver_id = auth.uid()
     and status in ('accepted', 'driver_arriving', 'in_progress');

  return found;
end;
$function$;

create or replace function public.clear_terminal_trip_location()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if new.status in ('completed', 'cancelled') then
    new.driver_latitude := null;
    new.driver_longitude := null;
    new.driver_location_updated_at := null;
  end if;
  return new;
end;
$function$;

drop trigger if exists clear_terminal_trip_location on public.trips;
create trigger clear_terminal_trip_location
before insert or update of status on public.trips
for each row
execute function public.clear_terminal_trip_location();

create index if not exists vehicle_locations_updated_at_idx
  on public.vehicle_locations (updated_at);

-- GPS is operational data, not a permanent trip-history record.
-- Purge stale vehicle positions after 24 hours, and clear any legacy terminal-trip coordinates.
create extension if not exists pg_cron with schema pg_catalog;

create or replace function public.purge_stale_location_data()
returns bigint
language plpgsql
security definer
set search_path to ''
as $function$
declare
  removed_locations bigint := 0;
  cleared_trip_locations bigint := 0;
begin
  delete from public.vehicle_locations
   where updated_at < now() - interval '24 hours';
  get diagnostics removed_locations = row_count;

  update public.trips
     set driver_latitude = null,
         driver_longitude = null,
         driver_location_updated_at = null
   where status in ('completed', 'cancelled')
     and driver_location_updated_at < now() - interval '24 hours';
  get diagnostics cleared_trip_locations = row_count;

  return removed_locations + cleared_trip_locations;
end;
$function$;

revoke all on function public.purge_stale_location_data() from public, anon, authenticated;
grant execute on function public.purge_stale_location_data() to service_role;

do $schedule$
declare
  existing_job bigint;
begin
  select jobid into existing_job
    from cron.job
   where jobname = 'taxiya-purge-stale-location-data';

  if existing_job is not null then
    perform cron.unschedule(existing_job);
  end if;

  perform cron.schedule(
    'taxiya-purge-stale-location-data',
    '*/15 * * * *',
    'select public.purge_stale_location_data();'
  );
end;
$schedule$;
