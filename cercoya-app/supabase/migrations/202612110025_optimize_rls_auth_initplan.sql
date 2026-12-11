-- TAXIYA-APP: evaluate auth.uid() once per statement in row-level security policies.
alter policy "Users can read their own profile"
  on public.profiles
  using ((select auth.uid()) = id);

alter policy "Payment participants can read their payments"
  on public.trip_payments
  using ((select auth.uid()) = passenger_id or (select auth.uid()) = driver_id);

alter policy "Passengers can create their own trips"
  on public.trips
  with check (
    (select auth.uid()) = passenger_id
    and assigned_driver_id is null
    and assigned_vehicle_id is null
    and status = 'requested'
    and pickup_latitude is not null
    and pickup_longitude is not null
    and pickup_province is not null
    and accepted_at is null
    and completed_at is null
    and cancelled_at is null
    and quoted_fare_cents is null
    and final_fare_cents is null
    and platform_fee_cents is null
    and driver_payout_cents is null
  );

alter policy "Trip participants can read their trips"
  on public.trips
  using ((select auth.uid()) = passenger_id or (select auth.uid()) = assigned_driver_id);

alter policy "Drivers can read their own vehicle locations"
  on public.vehicle_locations
  using ((select auth.uid()) = driver_id);

alter policy "Drivers can read their own vehicles"
  on public.vehicles
  using ((select auth.uid()) = driver_id);
