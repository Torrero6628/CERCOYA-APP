-- Remove the legacy one-argument cancellation RPC so every server call
-- must explicitly state whether the EUR 5 fee has owner/legal approval.
drop function if exists public.cancel_my_trip_request(uuid);
