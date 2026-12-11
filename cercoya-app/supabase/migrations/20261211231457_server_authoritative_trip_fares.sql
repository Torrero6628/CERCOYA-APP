-- TAXIYA-APP: fare authority is server-side only.
-- Taxi fares must originate from a verified taximeter integration.
-- VTC fares must originate from a server-generated locked quote.

alter table public.trips
  add column if not exists fare_source text,
  add column if not exists meter_final_fare_cents integer,
  add column if not exists meter_verified_at timestamptz,
  add column if not exists meter_source text;

alter table public.trips
  drop constraint if exists trips_fare_source_check;

alter table public.trips
  add constraint trips_fare_source_check
  check (fare_source is null or fare_source in ('server_vtc_quote', 'verified_taximeter'));

alter table public.trips
  drop constraint if exists trips_meter_fare_positive_check;

alter table public.trips
  add constraint trips_meter_fare_positive_check
  check (meter_final_fare_cents is null or meter_final_fare_cents > 0);

create or replace function public.complete_driver_trip(p_trip_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  trip_row record;
  fare_cents integer;
  fee_cents integer;
  payout_cents integer;
  payment_row record;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  perform pg_advisory_xact_lock(7242026, 41004);

  select t.id, t.passenger_id, t.assigned_driver_id, t.assigned_vehicle_id,
         t.status, t.service_type, t.quoted_fare_cents, t.meter_final_fare_cents,
         t.meter_verified_at, t.meter_source, t.fare_source, t.final_fare_cents
    into trip_row
    from public.trips t
   where t.id = p_trip_id
     and t.assigned_driver_id = auth.uid()
   for update;

  if not found then
    raise exception 'Trip not found or not assigned to this driver';
  end if;

  if trip_row.status <> 'in_progress' or trip_row.final_fare_cents is not null then
    raise exception 'Only an unfinished in-progress trip can be completed';
  end if;

  if trip_row.service_type = 'taxi' then
    if trip_row.fare_source <> 'verified_taximeter'
       or trip_row.meter_final_fare_cents is null
       or trip_row.meter_final_fare_cents < 1
       or trip_row.meter_verified_at is null
       or nullif(btrim(trip_row.meter_source), '') is null then
      raise exception 'Taxi completion requires verified official taximeter data. Manual fare entry is not accepted.';
    end if;
    fare_cents := trip_row.meter_final_fare_cents;
  elsif trip_row.service_type = 'vtc' then
    if trip_row.fare_source <> 'server_vtc_quote'
       or trip_row.quoted_fare_cents is null
       or trip_row.quoted_fare_cents < 1 then
      raise exception 'VTC completion requires a locked server-generated fare quote.';
    end if;
    fare_cents := trip_row.quoted_fare_cents;
  else
    raise exception 'Unsupported trip service type';
  end if;

  if fare_cents > 10000000 then
    raise exception 'Fare exceeds the permitted maximum';
  end if;

  fee_cents := round(fare_cents::numeric * 500 / 10000)::integer;
  payout_cents := fare_cents - fee_cents;

  update public.trips
     set status = 'completed',
         final_fare_cents = fare_cents,
         platform_fee_cents = fee_cents,
         driver_payout_cents = payout_cents,
         completed_at = now(),
         updated_at = now()
   where id = p_trip_id
     and assigned_driver_id = auth.uid()
     and status = 'in_progress'
     and final_fare_cents is null;

  if not found then
    raise exception 'Trip completion conflict; refresh and try again';
  end if;

  insert into public.trip_payments (
    trip_id, passenger_id, driver_id, currency, amount_cents,
    platform_fee_cents, driver_payout_cents, commission_bps,
    payment_status, payment_provider
  ) values (
    trip_row.id, trip_row.passenger_id, trip_row.assigned_driver_id, 'EUR',
    fare_cents, fee_cents, payout_cents, 500, 'pending', 'stripe'
  )
  on conflict (trip_id) do nothing;

  select p.passenger_id, p.driver_id, p.amount_cents,
         p.platform_fee_cents, p.driver_payout_cents, p.commission_bps
    into payment_row
    from public.trip_payments p
   where p.trip_id = trip_row.id
   for update;

  if not found
     or payment_row.passenger_id <> trip_row.passenger_id
     or payment_row.driver_id is distinct from trip_row.assigned_driver_id
     or payment_row.amount_cents <> fare_cents
     or payment_row.platform_fee_cents <> fee_cents
     or payment_row.driver_payout_cents <> payout_cents
     or payment_row.commission_bps <> 500 then
    raise exception 'Payment ledger conflict; trip completion rolled back';
  end if;

  if trip_row.assigned_vehicle_id is not null then
    update public.vehicles
       set is_available = is_online,
           updated_at = now()
     where id = trip_row.assigned_vehicle_id
       and driver_id = auth.uid()
       and verification_status = 'approved';
  end if;

  perform public.dispatch_waiting_trips();
  return 'completed';
end;
$$;

-- Close the old client-controlled fare endpoint. Existing clients cannot
-- bypass the new fare-source checks by continuing to send a price.
drop function if exists public.complete_driver_trip_with_fare(uuid, integer);

create function public.complete_driver_trip_with_fare(
  p_trip_id uuid,
  p_final_fare_cents integer
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  raise exception 'Driver-entered fares are disabled. Use server-verified fare data.';
end;
$$;

revoke all on function public.complete_driver_trip(uuid) from public, anon;
grant execute on function public.complete_driver_trip(uuid) to authenticated;
revoke all on function public.complete_driver_trip_with_fare(uuid, integer) from public, anon;
grant execute on function public.complete_driver_trip_with_fare(uuid, integer) to authenticated;

comment on function public.complete_driver_trip(uuid) is
  'Completes a trip only from a server-locked VTC quote or verified official taximeter data; calculates the fixed 5% platform commission and creates the Stripe payment ledger atomically.';
