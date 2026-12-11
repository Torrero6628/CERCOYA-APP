-- TAXIYA-APP: save a passenger card for off-session cancellation fees.
-- A passenger cancellation after driver acceptance incurs EUR 5, retained entirely by TAXIYA.
alter table public.profiles
  add column if not exists stripe_customer_id text,
  add column if not exists stripe_default_payment_method_id text,
  add column if not exists stripe_card_setup_at timestamptz;

create unique index if not exists profiles_stripe_customer_id_unique
  on public.profiles (stripe_customer_id)
  where stripe_customer_id is not null;

alter table public.trips
  add column if not exists cancellation_fee_cents integer not null default 0,
  add column if not exists cancellation_fee_status text not null default 'none',
  add column if not exists stripe_cancellation_payment_intent_id text;

alter table public.trips
  drop constraint if exists trips_cancellation_fee_status_check;
alter table public.trips
  add constraint trips_cancellation_fee_status_check
  check (cancellation_fee_status in ('none','pending','paid','failed'));

alter table public.trips
  drop constraint if exists trips_cancellation_fee_amount_check;
alter table public.trips
  add constraint trips_cancellation_fee_amount_check
  check (
    (cancellation_fee_status = 'none' and cancellation_fee_cents = 0)
    or
    (cancellation_fee_status <> 'none' and cancellation_fee_cents = 500)
  );

create or replace function public.cancel_my_trip_request(
  p_trip_id uuid,
  p_passenger_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $cancel$
declare
  trip_row public.trips%rowtype;
  fee_required boolean;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Trusted server access required';
  end if;

  select * into trip_row
    from public.trips
   where id = p_trip_id and passenger_id = p_passenger_id
   for update;

  if not found then
    raise exception 'Trip not found for this passenger';
  end if;

  if trip_row.status = 'cancelled' then
    return jsonb_build_object(
      'cancelled', true,
      'fee_required', trip_row.cancellation_fee_cents = 500,
      'fee_status', trip_row.cancellation_fee_status
    );
  end if;

  if trip_row.status = 'requested' then
    fee_required := false;
  elsif trip_row.status in ('accepted','driver_arriving') then
    fee_required := true;
  else
    raise exception 'This trip can no longer be cancelled';
  end if;

  update public.trips
     set status = 'cancelled',
         cancelled_at = now(),
         updated_at = now(),
         cancellation_fee_cents = case when fee_required then 500 else 0 end,
         cancellation_fee_status = case when fee_required then 'pending' else 'none' end
   where id = p_trip_id;

  update public.trip_driver_offers
     set status = 'superseded', responded_at = now()
   where trip_id = p_trip_id and status = 'pending';

  return jsonb_build_object(
    'cancelled', true,
    'fee_required', fee_required,
    'fee_status', case when fee_required then 'pending' else 'none' end
  );
end;
$cancel$;

revoke all on function public.cancel_my_trip_request(uuid, uuid) from public, anon, authenticated;
grant execute on function public.cancel_my_trip_request(uuid, uuid) to service_role;

comment on column public.trips.cancellation_fee_cents is
  'Fixed EUR 5 passenger cancellation fee, charged only when passenger cancels after driver acceptance; retained by TAXIYA.';
