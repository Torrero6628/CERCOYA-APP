-- TAXIYA-APP: hosted Stripe Checkout session tracking.
-- Apply after migration 012. Payment rows remain server-write-only.

alter table public.trip_payments
  add column if not exists stripe_checkout_session_id text;

create unique index if not exists trip_payments_stripe_checkout_session_unique
  on public.trip_payments (stripe_checkout_session_id)
  where stripe_checkout_session_id is not null;

comment on column public.trip_payments.stripe_checkout_session_id is
  'Stripe Checkout Session identifier; set only by trusted server-side payment endpoints.';
