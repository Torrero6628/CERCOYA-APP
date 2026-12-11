-- Drivers may read only their own latest vehicle location.
-- This is required by the trip visibility policy, which verifies that a
-- driver's GPS heartbeat is fresh before exposing a matching open request.
-- GPS writes remain restricted to the SECURITY DEFINER location RPC.
drop policy if exists "Drivers can read their own vehicle locations" on public.vehicle_locations;
create policy "Drivers can read their own vehicle locations"
  on public.vehicle_locations
  for select
  to authenticated
  using (auth.uid() = driver_id);

comment on policy "Drivers can read their own vehicle locations" on public.vehicle_locations is
  'A driver can read only their own GPS rows; location writes remain RPC-only.';
