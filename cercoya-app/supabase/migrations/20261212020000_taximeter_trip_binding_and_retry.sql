-- Bind each registered physical meter to the taxi trip when the driver starts it.
alter table public.taximeter_devices
  add column if not exists active_trip_id uuid references public.trips(id) on delete restrict;

create unique index if not exists taximeter_devices_one_per_vehicle_idx
  on public.taximeter_devices(vehicle_id) where is_active = true;

create or replace function public.bind_active_taximeter_trip()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.service_type = 'taxi' and new.status = 'in_progress' then
    if tg_op = 'INSERT' then
      update public.taximeter_devices
         set active_trip_id = new.id, updated_at = now()
       where vehicle_id = new.assigned_vehicle_id
         and is_active = true
         and (active_trip_id is null or active_trip_id = new.id);
    elsif old.status is distinct from new.status
       or old.assigned_vehicle_id is distinct from new.assigned_vehicle_id then
      update public.taximeter_devices
         set active_trip_id = new.id, updated_at = now()
       where vehicle_id = new.assigned_vehicle_id
         and is_active = true
         and (active_trip_id is null or active_trip_id = new.id);
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trips_bind_taximeter_on_start on public.trips;
create trigger trips_bind_taximeter_on_start
after insert or update of status, assigned_vehicle_id on public.trips
for each row execute function public.bind_active_taximeter_trip();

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

  -- Lock the trip before the device, matching trip-start trigger lock order.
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
