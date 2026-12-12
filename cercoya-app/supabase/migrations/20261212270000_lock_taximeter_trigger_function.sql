-- Trigger-only SECURITY DEFINER function: callers must not invoke it directly.
-- PostgreSQL triggers continue to execute the function without granting client EXECUTE.
revoke all on function public.bind_active_taximeter_trip()
  from public, anon, authenticated;
grant execute on function public.bind_active_taximeter_trip()
  to service_role;
