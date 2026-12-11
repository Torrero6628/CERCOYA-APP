-- Use the same verified Stripe default payment method field that the card setup webhook writes.
-- The earlier guard checked the legacy stripe_payment_method_id column and blocked
-- passengers even after their card had been successfully saved.
drop trigger if exists require_passenger_payment_method on public.trips;
drop function if exists public.require_passenger_payment_method();

-- Keep the current authenticated guard as the single source of truth.
