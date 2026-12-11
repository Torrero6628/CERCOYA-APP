-- TAXIYA-APP safety guard:
-- Do not automatically assign a trip using service type and queue order alone.
-- The booking form currently stores addresses but does not yet submit pickup
-- coordinates, so a nearest-driver decision cannot be made reliably.
-- Drivers can still see compatible open requests and accept them atomically.

create or replace function public.dispatch_waiting_trips()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Automatic assignment remains disabled until booking geocoding and a
  -- verified proximity/routing policy are implemented and tested.
  return 0;
end;
$$;

revoke all on function public.dispatch_waiting_trips() from public, anon, authenticated;

comment on function public.dispatch_waiting_trips() is
  'Safety guard: automatic dispatch is disabled until trip pickup coordinates are captured and proximity matching is production-ready. Compatible drivers can manually accept requests.';
