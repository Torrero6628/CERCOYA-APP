-- TAXIYA-APP commission is fixed at 10% for every new payment.
-- The old 5% value is no longer an allowed database state.
alter table public.trip_payments
  drop constraint if exists trip_payments_fee_split_check;

alter table public.trip_payments
  add constraint trip_payments_fee_split_check
  check (
    platform_fee_cents + driver_payout_cents = amount_cents
    and platform_fee_cents = round(amount_cents::numeric * commission_bps::numeric / 10000)::integer
    and commission_bps = 1000
  );

-- Validate the Spain-wide province checks against all existing rows.
-- Production currently contains no vehicles or trips, but validation makes
-- the constraints enforceable for the entire table, including historical data.
alter table public.vehicles
  validate constraint vehicles_service_province_es_check;

alter table public.trips
  validate constraint trips_pickup_province_es_check;
