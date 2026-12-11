-- TAXIYA.ES: prevent broad row-level access to unassigned trip requests.
-- Drivers receive only the limited fields exposed by list_open_trip_requests().
-- The previous policy exposed complete trip rows (including passenger and
-- coordinate fields) to every matching available driver session.

drop policy if exists "Available verified drivers can view matching requests"
  on public.trips;

comment on table public.trips is
  'TAXIYA.ES trip requests and lifecycle. Passengers and assigned drivers can read their own trips; compatible drivers see only limited open-request fields through list_open_trip_requests().';
