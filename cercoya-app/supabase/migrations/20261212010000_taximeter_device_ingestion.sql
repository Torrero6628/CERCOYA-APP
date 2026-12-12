-- TAXIYA-APP: trusted taximeter device registry and signed reading ingestion.
-- Device secrets are private server-side credentials; no client role can read or write them.

create table if not exists public.taximeter_devices (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles(id) on delete restrict,
  provider text not null check (provider in ('spartan_titan', 'taxitronic', 'hale', 'other')),
  device_id text not null unique,
  webhook_secret text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (length(btrim(device_id)) between 3 and 160),
  check (length(webhook_secret) >= 32)
);

create index if not exists taximeter_devices_vehicle_idx
  on public.taximeter_devices(vehicle_id);

alter table public.taximeter_devices enable row level security;
revoke all on public.taximeter_devices from public, anon, authenticated;

create table if not exists public.taximeter_readings (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  provider_event_id text not null,
  device_id text not null,
  vehicle_id uuid not null references public.vehicles(id) on delete restrict,
  trip_id uuid not null references public.trips(id) on delete restrict,
  fare_cents integer not null check (fare_cents > 0),
  currency text not null default 'EUR' check (currency = 'EUR'),
  tariff_id text,
  distance_meters integer check (distance_meters is null or distance_meters >= 0),
  meter_started_at timestamptz,
  meter_ended_at timestamptz not null,
  received_at timestamptz not null default now(),
  unique(provider, provider_event_id)
);

create index if not exists taximeter_readings_trip_idx
  on public.taximeter_readings(trip_id);

alter table public.taximeter_readings enable row level security;
revoke all on public.taximeter_readings from public, anon, authenticated;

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
  if p_provider not in ('spartan_titan', 'taxitronic', 'hale', 'other')
     or nullif(btrim(p_device_id), '') is null
     or nullif(btrim(p_provider_event_id), '') is null
     or p_fare_cents is null or p_fare_cents < 1 or p_fare_cents > 10000000
     or p_currency <> 'EUR'
     or p_meter_ended_at is null
     or (p_meter_started_at is not null and p_meter_started_at > p_meter_ended_at)
     or (p_distance_meters is not null and p_distance_meters < 0) then
    raise exception 'Invalid taximeter reading';
  end if;

  select d.id, d.vehicle_id, d.provider
    into device_row
    from public.taximeter_devices d
   where d.device_id = p_device_id
     and d.provider = p_provider
     and d.is_active = true
   for update;

  if not found then
    raise exception 'Unknown or inactive taximeter device';
  end if;

  select t.id, t.status, t.service_type, t.assigned_driver_id,
         t.assigned_vehicle_id, t.fare_source, t.meter_final_fare_cents
    into trip_row
    from public.trips t
   where t.id = p_trip_id
   for update;

  if not found
     or trip_row.service_type <> 'taxi'
     or trip_row.status <> 'in_progress'
     or trip_row.assigned_vehicle_id is distinct from device_row.vehicle_id
     or trip_row.fare_source is not null
     or trip_row.meter_final_fare_cents is not null then
    raise exception 'Taximeter device does not match an unfinished taxi trip';
  end if;

  if not exists (
    select 1 from public.vehicles v
     where v.id = device_row.vehicle_id
       and v.driver_id = trip_row.assigned_driver_id
       and v.service_type = 'taxi'
       and v.verification_status = 'approved'
  ) then
    raise exception 'Taximeter vehicle is not approved for this driver';
  end if;

  select r.trip_id, r.fare_cents
    into existing_row
    from public.taximeter_readings r
   where r.provider = p_provider
     and r.provider_event_id = p_provider_event_id;

  if found then
    if existing_row.trip_id = p_trip_id and existing_row.fare_cents = p_fare_cents then
      return 'duplicate';
    end if;
    raise exception 'Taximeter event identifier was already used';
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

comment on table public.taximeter_devices is
  'Private registry of approved physical taximeter devices and their signed-webhook credentials. Managed only by trusted server/admin operations.';
comment on table public.taximeter_readings is
  'Immutable audit trail of signed final readings received from registered physical taxi meters.';
