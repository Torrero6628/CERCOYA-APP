-- CERCOYA: atomic first-available vehicle dispatch.
-- Apply after 202612100001_initial_schema.sql,
-- 202612100002_trips_and_payments.sql and
-- 202612100003_driver_controls.sql.
--
-- This first dispatch version matches by service type and request age.
-- GPS distance ranking is intentionally a separate future step.

alter table public.trips
  add column if not exists assigned_vehicle_id uuid
    references public.vehicles (id) on delete set null;

create index if not exists trips_vehicle_status_idx
  on public.trips (assigned_vehicle_id, status);

create unique index if not exists trips_one_active_trip_per_vehicle
  on public.trips (assigned_vehicle_id)
  where assigned_vehicle_id is not null
    and status in ('accepted', 'driver_arriving', 'in_progress');

create unique index if not exists trips_one_active_trip_per_driver
  on public.trips (assigned_driver_id)
  where assigned_driver_id is not null
    and status in ('accepted', 'driver_arriving', 'in_progress');

create or replace function public.dispatch_waiting_trips()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  vehicle_row record;
  trip_row record;
  assigned_count integer := 0;
begin
  -- Serialize dispatch attempts so a request and a driver going online
  -- cannot claim the same trip or vehicle concurrently.
  perform pg_advisory_xact_lock(7242026, 41004);

  for vehicle_row in
    select v.id, v.driver_id, v.service_type
      from public.vehicles v
     where v.is_available = true
       and v.verification_status = 'approved'
       and not exists (
         select 1
           from public.trips active_trip
          where active_trip.assigned_vehicle_id = v.id
            and active_trip.status in ('accepted', 'driver_arriving', 'in_progress')
       )
       and not exists (
         select 1
           from public.trips driver_trip
          where driver_trip.assigned_driver_id = v.driver_id
            and driver_trip.status in ('accepted', 'driver_arriving', 'in_progress')
       )
     order by v.updated_at asc, v.created_at asc
     for update of v skip locked
  loop
    select t.id
      into trip_row
      from public.trips t
     where t.status = 'requested'
       and t.service_type = vehicle_row.service_type
     order by t.requested_at asc, t.created_at asc
     limit 1
     for update of t skip locked;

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
       and status = 'requested';

    if found then
      update public.vehicles
         set is_available = false,
             updated_at = now()
       where id = vehicle_row.id
         and is_available = true;

      assigned_count := assigned_count + 1;
    end if;
  end loop;

  return assigned_count;
end;
$$;

revoke all on function public.dispatch_waiting_trips() from public, anon, authenticated;

-- When a passenger submits a request, immediately try to match an online
-- approved vehicle of the same service type.
create or replace function public.dispatch_after_trip_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.dispatch_waiting_trips();
  return new;
end;
$$;

drop trigger if exists dispatch_new_trip_request on public.trips;
create trigger dispatch_new_trip_request
  after insert on public.trips
  for each row
  when (new.status = 'requested')
  execute function public.dispatch_after_trip_request();

-- When a driver goes online, also try to serve requests that were already
-- waiting before the vehicle became available.
create or replace function public.set_vehicle_availability(
  p_vehicle_id uuid,
  p_is_available boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed boolean;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  update public.vehicles
     set is_available = p_is_available,
         updated_at = now()
   where id = p_vehicle_id
     and driver_id = auth.uid()
     and verification_status = 'approved'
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

  if changed and p_is_available then
    perform public.dispatch_waiting_trips();
  end if;

  return changed;
end;
$$;

revoke all on function public.set_vehicle_availability(uuid, boolean) from public;
grant execute on function public.set_vehicle_availability(uuid, boolean) to authenticated;

comment on column public.trips.assigned_vehicle_id is
  'Vehicle assigned by the trusted dispatch function; never set by passenger clients.';
