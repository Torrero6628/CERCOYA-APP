-- Preserve the distinction between a partial and a full Stripe refund.
alter table public.trip_payments
  drop constraint if exists trip_payments_payment_status_check;

alter table public.trip_payments
  add constraint trip_payments_payment_status_check
  check (payment_status in ('pending', 'authorized', 'paid', 'partially_refunded', 'failed', 'refunded'));

create or replace function public.record_stripe_refund(
  p_payment_intent_id text,
  p_amount_refunded integer
)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if p_payment_intent_id is null
     or length(btrim(p_payment_intent_id)) < 8
     or p_amount_refunded is null
     or p_amount_refunded < 1 then
    raise exception 'Invalid Stripe refund reference or amount';
  end if;

  update public.trip_payments
     set refunded_amount_cents = greatest(refunded_amount_cents, p_amount_refunded),
         payment_status = case
           when greatest(refunded_amount_cents, p_amount_refunded) >= amount_cents then 'refunded'
           else 'partially_refunded'
         end,
         refunded_at = coalesce(refunded_at, now()),
         updated_at = now()
   where provider_payment_id = p_payment_intent_id
     and payment_status in ('paid', 'partially_refunded', 'refunded')
     and p_amount_refunded <= amount_cents;

  return found;
end;
$function$;
