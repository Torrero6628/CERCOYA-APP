-- TAXIYA-APP security correction: the trip GPS update RPC is intended for
-- authenticated drivers only. Revoking PUBLIC alone is insufficient if an
-- explicit/default grant exists for the anon API role.
revoke all on function public.update_driver_trip_location(uuid, double precision, double precision)
  from public, anon;
grant execute on function public.update_driver_trip_location(uuid, double precision, double precision)
  to authenticated, service_role;
