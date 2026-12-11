-- TAXIYA-APP: store the connected Stripe account for each driver.
-- This stores only the provider account ID; secret keys remain server-side.

alter table public.profiles
  add column if not exists stripe_account_id text;

create unique index if not exists profiles_stripe_account_id_unique
  on public.profiles (stripe_account_id)
  where stripe_account_id is not null;

comment on column public.profiles.stripe_account_id is
  'Stripe Connect account ID for driver payouts. Written only by trusted server-side code.';
