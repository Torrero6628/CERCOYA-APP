-- Require a registered, idle physical meter before a taxi trip can enter in_progress.
-- Lock order is trips -> taximeter_devices in both the start guard and reading RPC,
-- preventing the trip/device lock inversion that could otherwise deadlock.

create or replace function public.require_taximeter_before_taxi_trip_start()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meter_row record;
  should_guard boolean := false;
begin
  if tg_op = 'INSERT' then
    should_guard := true;
  else
    should_guard :=
      old.status is distinct from new.status
      or old.assigned_vehicle_id is distinct from new.assigned_vehicle_id
      or old.assigned_driver_id is distinct from new.assigned_driver_id
      or old.service_type is distinct from new.service_type;
  end if;

  if new.service_type <> 'taxi'
     or new.status <> 'in_progress'
     or not should_guard then
    return new;
  end if;

  if new.assigned_vehicle_id is null or new.assigned_driver_id is null then
    raise exception 'A verified taxi vehicle and driver are required before starting the trip';
  end if;

  select d.id, d.active_trip_id
    into meter_row
    from public.taximeter_devices d
    join public.vehicles v on v.id = d.vehicle_id
   where d.vehicle_id = new.assigned_vehicle_id
     and d.is_active = true
     and v.driver_id = new.assigned_driver_id
     and v.service_type = 'taxi'
     and v.verification_status = 'approved'
   for update of d;

  if not found then
    raise exception 'A registered active taximeter is required before starting a taxi trip';
  end if;

  if meter_row.active_trip_id is not null
     and meter_row.active_trip_id is distinct from new.id then
    raise exception 'This taximeter is already assigned to another active trip';
  end if;

  return new;
end;
$$;

drop trigger if exists trips_require_taximeter_before_start on public.trips;
create trigger trips_require_taximeter_before_start
before insert or update of status, assigned_vehicle_id, assigned_driver_id, service_type
on public.trips
for each row
execute function public.require_taximeter_before_taxi_trip_start();

-- Use the same trip -> device lock order as the start guard.
create or replace function public.record_verified_taximeter_reading(
  p_provider text,
  p_device_id text,
  p_provider_event_id text,
  p_trip_id uuid,
  p_fare_cents integer,
  p_currency text,
  p_tariff_id text,
  p_distance_meters integer,
  p_meter_started_at timestamptz,
  p_meter_ended_at timestamptz
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  device_row record;
  trip_row record;
  existing_row record;
begin
  if p_provider is null
     or p_provider not in ('spartan_titan', 'taxitronic', 'hale', 'other')
     or nullif(btrim(p_device_id), '') is null
     or nullif(btrim(p_provider_event_id), '') is null
     or p_trip_id is null
     or p_fare_cents is null or p_fare_cents < 1 or p_fare_cents > 10000000
     or p_currency is distinct from 'EUR'
     or p_meter_ended_at is null
     or (p_meter_started_at is not null and p_meter_started_at > p_meter_ended_at)
     or (p_distance_meters is not null and p_distance_meters < 0) then
    raise exception 'Invalid taximeter reading';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_provider), hashtext(p_provider_event_id));

  select r.device_id, r.trip_id, r.fare_cents, r.meter_ended_at
    into existing_row
    from public.taximeter_readings r
   where r.provider = p_provider
     and r.provider_event_id = p_provider_event_id;

  if found then
    if existing_row.device_id = p_device_id
       and existing_row.trip_id = p_trip_id
       and existing_row.fare_cents = p_fare_cents
       and existing_row.meter_ended_at = p_meter_ended_at then
      return 'duplicate';
    end if;
    raise exception 'Taximeter event identifier was already used';
  end if;

  -- Lock the trip first, matching the order used by the BEFORE start trigger.
  select t.id, t.status, t.service_type, t.assigned_driver_id,
         t.assigned_vehicle_id, t.fare_source, t.meter_final_fare_cents
    into trip_row
    from public.trips t
   where t.id = p_trip_id
   for update;

  if not found
     or trip_row.service_type <> 'taxi'
     or trip_row.status <> 'in_progress'
     or trip_row.assigned_vehicle_id is null
     or trip_row.fare_source is not null
     or trip_row.meter_final_fare_cents is not null then
    raise exception 'Taximeter device does not match an unfinished taxi trip';
  end if;

  select d.id, d.vehicle_id, d.provider, d.active_trip_id
    into device_row
    from public.taximeter_devices d
   where d.device_id = p_device_id
     and d.provider = p_provider
     and d.is_active = true
   for update;

  if not found then
    raise exception 'Unknown or inactive taximeter device';
  end if;

  if device_row.active_trip_id is distinct from p_trip_id
     or trip_row.assigned_vehicle_id is distinct from device_row.vehicle_id then
    raise exception 'Taximeter device is not bound to this active trip';
  end if;

  if not exists (
    select 1
      from public.vehicles v
     where v.id = device_row.vehicle_id
       and v.driver_id = trip_row.assigned_driver_id
       and v.service_type = 'taxi'
       and v.verification_status = 'approved'
  ) then
    raise exception 'Taximeter vehicle is not approved for this driver';
  end if;

  insert into public.taximeter_readings (
    provider, provider_event_id, device_id, vehicle_id, trip_id,
    fare_cents, currency, tariff_id, distance_meters,
    meter_started_at, meter_ended_at
  ) values (
    p_provider, p_provider_event_id, p_device_id, device_row.vehicle_id, p_trip_id,
    p_fare_cents, p_currency, nullif(btrim(p_tariff_id), ''), p_distance_meters,
    p_meter_started_at, p_meter_ended_at
  );

  update public.trips
     set fare_source = 'verified_taximeter',
         meter_final_fare_cents = p_fare_cents,
         meter_verified_at = now(),
         meter_source = p_provider || ':' || p_device_id,
         updated_at = now()
   where id = p_trip_id
     and status = 'in_progress'
     and fare_source is null
     and meter_final_fare_cents is null;

  if not found then
    raise exception 'Taximeter reading could not be attached to the trip';
  end if;

  return 'recorded';
end;
$$;

revoke all on function public.record_verified_taximeter_reading(
  text, text, text, uuid, integer, text, text, integer, timestamptz, timestamptz
) from public, anon, authenticated;
grant execute on function public.record_verified_taximeter_reading(
  text, text, text, uuid, integer, text, text, integer, timestamptz, timestamptz
) to service_role;

revoke all on function public.require_taximeter_before_taxi_trip_start()
  from public, anon, authenticated;
