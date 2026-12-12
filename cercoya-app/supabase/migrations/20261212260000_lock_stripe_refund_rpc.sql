-- The Stripe refund recorder is a server-side webhook RPC only.
-- It is SECURITY DEFINER and must never be callable by browser/API roles.
revoke all on function public.record_stripe_refund(text, integer)
  from public, anon, authenticated;
grant execute on function public.record_stripe_refund(text, integer)
  to service_role;
