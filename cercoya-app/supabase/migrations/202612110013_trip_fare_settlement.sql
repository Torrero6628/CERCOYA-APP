-- TAXIYA-APP: authoritative fare settlement and Stripe Checkout session linkage.
-- Drivers can submit a final fare only for their own in-progress trip.
-- The database calculates the fixed 5% platform commission; clients cannot write fare fields.

alter table public.trip_payments
  add column if not exists stripe_checkout_session_id text;

create unique index if not exists trip_payments_stripe_checkout_session_unique
  on public.trip_payments (stripe_checkout_session_id)
  where stripe_checkout_session_id is not null;

comment on column public.trip_payments.stripe_checkout_session_id is
  'Stripe Checkout Session identifier; set only by trusted server-side payment endpoints.';

create or replace function public.complete_driver_trip_with_fare(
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

  select t.id, t.assigned_driver_id, t.assigned_vehicle_id, t.status, t.final_fare_cents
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

comment on function public.complete_driver_trip_with_fare(uuid, integer) is
  'Completes the authenticated driver’s in-progress trip, calculates the fixed 5% platform fee, stores the driver payout, and releases the vehicle.';
