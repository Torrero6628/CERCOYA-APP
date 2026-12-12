-- Track full and partial Stripe refunds without losing the original fare split.
alter table public.trip_payments
  add column if not exists refunded_amount_cents integer not null default 0;

alter table public.trip_payments
  drop constraint if exists trip_payments_refunded_amount_check;

alter table public.trip_payments
  add constraint trip_payments_refunded_amount_check
  check (refunded_amount_cents >= 0 and refunded_amount_cents <= amount_cents);

comment on column public.trip_payments.refunded_amount_cents is
  'Cumulative amount refunded by Stripe, in EUR cents; updated idempotently from charge.refunded webhooks.';
