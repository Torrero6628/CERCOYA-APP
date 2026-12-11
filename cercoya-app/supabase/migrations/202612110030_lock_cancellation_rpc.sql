-- Close the legacy passenger-callable cancellation RPC. All cancellations must
-- pass through the authenticated server route so accepted-trip fees are collected.
revoke all on function public.cancel_my_trip_request(uuid) from public, anon, authenticated;
revoke all on function public.cancel_my_trip_request(uuid, uuid) from public, anon, authenticated;
grant execute on function public.cancel_my_trip_request(uuid, uuid) to service_role;
