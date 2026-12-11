-- CERCOYA: connect driver trip actions to passenger-visible trip status.
-- Apply after migrations 001-004.

-- Keep a driver's choice to be online separate from temporary vehicle occupancy.
alter table public.vehicles
  add column if not exists is_online boolean not null default false;

update public.vehicles
   set is_online = is_available
 where is_available = true
   and is_online = false;

comment on column public.vehicles.is_online is
  'Driver intent to receive trips. is_available is false while the vehicle is occupied.';

-- Dispatch only to approved vehicles whose driver explicitly remains online.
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
  perform pg_advisory_xact_lock(7242026, 41004);

  for vehicle_row in
    select v.id, v.driver_id, v.service_type
      from public.vehicles v
     where v.is_online = true
       and v.is_available = true
       and v.verification_status = 'approved'
       and not exists (
         select 1 from public.trips active_trip
          where active_trip.assigned_vehicle_id = v.id
            and active_trip.status in ('accepted', 'driver_arriving', 'in_progress')
       )
       and not exists (
         select 1 from public.trips driver_trip
          where driver_trip.assigned_driver_id = v.driver_id
            and driver_trip.status in ('accepted', 'driver_arriving', 'in_progress')
       )
     order by v.updated_at asc, v.created_at asc
     for update of v skip locked
  loop
    select t.id into trip_row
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
       where id = vehicle_row.id;
      assigned_count := assigned_count + 1;
    end if;
  end loop;

  return assigned_count;
end;
$$;

revoke all on function public.dispatch_waiting_trips() from public, anon, authenticated;

-- Going offline is remembered even if a trip is currently active.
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

  update public.vehicles v
     set is_online = p_is_available,
         is_available = p_is_available and not exists (
           select 1 from public.trips active_trip
            where active_trip.assigned_driver_id = auth.uid()
              and active_trip.status in ('accepted', 'driver_arriving', 'in_progress')
         ),
         updated_at = now()
   where v.id = p_vehicle_id
     and v.driver_id = auth.uid()
     and v.verification_status = 'approved';

  changed := found;

  if changed and p_is_available then
    perform public.dispatch_waiting_trips();
  end if;

  return changed;
end;
$$;

revoke all on function public.set_vehicle_availability(uuid, boolean) from public;
grant execute on function public.set_vehicle_availability(uuid, boolean) to authenticated;

-- The earlier workflow returned boolean; PostgreSQL requires DROP before
-- changing a function's return type to text.
drop function if exists public.update_driver_trip_status(uuid, text);

-- Only the assigned driver can advance a trip through the valid sequence.
create function public.update_driver_trip_status(
  p_trip_id uuid,
  p_new_status text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_status text;
  vehicle_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if p_new_status not in ('driver_arriving', 'in_progress', 'completed') then
    raise exception 'Invalid trip status';
  end if;

  perform pg_advisory_xact_lock(7242026, 41004);

  select t.status, t.assigned_vehicle_id
    into current_status, vehicle_id
    from public.trips t
   where t.id = p_trip_id
     and t.assigned_driver_id = auth.uid()
   for update;

  if not found then
    raise exception 'Trip not found or not assigned to this driver';
  end if;

  if not (
    (current_status = 'accepted' and p_new_status = 'driver_arriving')
    or (current_status = 'driver_arriving' and p_new_status = 'in_progress')
    or (current_status = 'in_progress' and p_new_status = 'completed')
  ) then
    raise exception 'Invalid trip status transition';
  end if;

  update public.trips
     set status = p_new_status,
         completed_at = case when p_new_status = 'completed' then now() else completed_at end,
         updated_at = now()
   where id = p_trip_id;

  if p_new_status = 'completed' and vehicle_id is not null then
    update public.vehicles
       set is_available = is_online,
           updated_at = now()
     where id = vehicle_id
       and driver_id = auth.uid()
       and verification_status = 'approved';

    if found then
      perform public.dispatch_waiting_trips();
    end if;
  end if;

  return p_new_status;
end;
$$;

revoke all on function public.update_driver_trip_status(uuid, text) from public, anon;
grant execute on function public.update_driver_trip_status(uuid, text) to authenticated;
