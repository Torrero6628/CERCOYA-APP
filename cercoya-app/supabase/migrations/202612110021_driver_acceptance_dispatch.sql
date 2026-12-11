-- TAXIYA-APP: a request is offered to eligible online drivers, never
-- auto-assigned. Only the driver's explicit accept_trip_request() call assigns it.
--
-- Drivers poll the RLS-filtered requested trips list in the driver dashboard.
-- RLS limits visibility to approved, online, available, same-service,
-- same-province vehicles with fresh GPS within 25 km and no active trip.

drop trigger if exists dispatch_new_trip_request on public.trips;

create or replace function public.dispatch_waiting_trips()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Kept as a compatibility hook for existing GPS/availability RPCs.
  -- Deliberately do not assign a trip here: drivers must accept explicitly.
  return 0;
end;
$$;

revoke all on function public.dispatch_waiting_trips() from public, anon, authenticated;

comment on function public.dispatch_waiting_trips() is
  'Compatibility no-op: open requests are exposed to eligible drivers by RLS; only accept_trip_request() can assign a driver and vehicle.';

comment on table public.trips is
  'Passenger requests remain requested until an eligible online driver explicitly accepts via accept_trip_request().';
