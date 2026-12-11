-- TAXIYA-APP: enforce fare-backed completion and create the payment ledger row.
-- Apply after 202612110013_trip_fare_settlement.sql.

-- The generic status RPC must not allow a driver to mark a trip completed
-- without recording the final fare and its 5% commission.
create or replace function public.update_driver_trip_status(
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
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if p_new_status not in ('driver_arriving', 'in_progress') then
    raise exception 'Invalid trip status; completion requires fare settlement';
  end if;

  perform pg_advisory_xact_lock(7242026, 41004);

  select t.status
    into current_status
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
  ) then
    raise exception 'Invalid trip status transition';
  end if;

  update public.trips
     set status = p_new_status,
         updated_at = now()
   where id = p_trip_id;

  return p_new_status;
end;
$$;

revoke all on function public.update_driver_trip_status(uuid, text) from public, anon;
grant execute on function public.update_driver_trip_status(uuid, text) to authenticated;

-- Replace settlement so a completed trip always has exactly one pending
-- Stripe payment-ledger row. The previous migration declared this function
-- with RETURNS text; PostgreSQL requires DROP before changing it to boolean.
drop function if exists public.complete_driver_trip_with_fare(uuid, integer);

-- Actual collection is performed by the server only after the passenger and
-- driver's connected account are verified.
create function public.complete_driver_trip_with_fare(
  p_trip_id uuid,
  p_final_fare_cents integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  trip_row record;
  fee_cents integer;
  payout_cents integer;
  payment_row record;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if p_final_fare_cents is null
     or p_final_fare_cents < 1
     or p_final_fare_cents > 10000000 then
    raise exception 'Final fare must be between EUR 0.01 and EUR 100,000.00';
  end if;

  perform pg_advisory_xact_lock(7242026, 41004);

  select t.id, t.passenger_id, t.assigned_driver_id, t.assigned_vehicle_id,
         t.status, t.final_fare_cents
    into trip_row
    from public.trips t
   where t.id = p_trip_id
     and t.assigned_driver_id = auth.uid()
   for update;

  if not found then
    raise exception 'Trip not found or not assigned to this driver';
  end if;

  if trip_row.status <> 'in_progress' or trip_row.final_fare_cents is not null then
    raise exception 'Only an unfinished in-progress trip can be settled';
  end if;

  fee_cents := round(p_final_fare_cents::numeric * 500 / 10000)::integer;
  payout_cents := p_final_fare_cents - fee_cents;

  update public.trips
     set status = 'completed',
         final_fare_cents = p_final_fare_cents,
         platform_fee_cents = fee_cents,
         driver_payout_cents = payout_cents,
         completed_at = now(),
         updated_at = now()
   where id = p_trip_id
     and assigned_driver_id = auth.uid()
     and status = 'in_progress'
     and final_fare_cents is null;

  if not found then
    raise exception 'Trip settlement conflict; refresh and try again';
  end if;

  insert into public.trip_payments (
    trip_id, passenger_id, driver_id, currency, amount_cents,
    platform_fee_cents, driver_payout_cents, commission_bps,
    payment_status, payment_provider
  ) values (
    trip_row.id, trip_row.passenger_id, trip_row.assigned_driver_id, 'EUR',
    p_final_fare_cents, fee_cents, payout_cents, 500, 'pending', 'stripe'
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
     or payment_row.amount_cents <> p_final_fare_cents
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
  return true;
end;
$$;

revoke all on function public.complete_driver_trip_with_fare(uuid, integer) from public, anon;
grant execute on function public.complete_driver_trip_with_fare(uuid, integer) to authenticated;

comment on function public.update_driver_trip_status(uuid, text) is
  'Advances driver_arriving and in_progress only. Trip completion must use complete_driver_trip_with_fare.';
comment on function public.complete_driver_trip_with_fare(uuid, integer) is
  'Completes an authenticated driver trip, calculates the fixed 5% fee, creates/validates its pending Stripe payment ledger row, and releases the vehicle.';
