-- TAXIYA-APP: save passenger cards for off-session cancellation fees.
-- A passenger must have a verified Stripe payment method before creating a trip.
alter table public.profiles
  add column if not exists stripe_customer_id text,
  add column if not exists stripe_payment_method_id text;

create unique index if not exists profiles_stripe_customer_id_unique
  on public.profiles (stripe_customer_id)
  where stripe_customer_id is not null;

create or replace function public.require_passenger_payment_method()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.profiles p
     where p.id = new.passenger_id
       and p.role = 'passenger'
       and p.stripe_customer_id is not null
       and p.stripe_payment_method_id is not null
  ) then
    raise exception 'A saved payment card is required before requesting a ride'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function public.require_passenger_payment_method() from public, anon, authenticated;

drop trigger if exists require_passenger_payment_method on public.trips;
create trigger require_passenger_payment_method
before insert on public.trips
for each row execute function public.require_passenger_payment_method();

alter table public.trips drop constraint if exists trips_status_check;
alter table public.trips add constraint trips_status_check
  check (status in ('requested','accepted','driver_arriving','in_progress','completed','cancelled','cancellation_pending'));

create table if not exists public.trip_cancellation_fees (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null unique references public.trips(id) on delete restrict,
  passenger_id uuid not null references public.profiles(id) on delete restrict,
  stripe_payment_intent_id text not null unique,
  amount_cents integer not null default 500 check (amount_cents = 500),
  currency text not null default 'EUR' check (currency = 'EUR'),
  payment_status text not null default 'paid' check (payment_status = 'paid'),
  created_at timestamptz not null default now()
);
alter table public.trip_cancellation_fees enable row level security;
revoke all on public.trip_cancellation_fees from public, anon, authenticated;

create or replace function public.begin_passenger_trip_cancellation(
  p_trip_id uuid,
  p_passenger_id uuid
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare previous_status text;
begin
  select t.status into previous_status
    from public.trips t
   where t.id = p_trip_id
     and t.passenger_id = p_passenger_id
     and t.assigned_driver_id is not null
     and t.status in ('accepted','driver_arriving')
   for update;

  if not found then
    return null;
  end if;

  update public.trips
     set status = 'cancellation_pending', updated_at = now()
   where id = p_trip_id and passenger_id = p_passenger_id
     and status = previous_status;

  if not found then return null; end if;
  return previous_status;
end;
$$;

create or replace function public.finish_passenger_trip_cancellation(
  p_trip_id uuid,
  p_passenger_id uuid,
  p_payment_intent_id text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_payment_intent_id is null or length(trim(p_payment_intent_id)) < 8 then
    raise exception 'A valid Stripe payment reference is required';
  end if;

  perform 1 from public.trips
   where id = p_trip_id and passenger_id = p_passenger_id
   for update;

  if not found then return false; end if;

  if exists (
    select 1 from public.trip_cancellation_fees f
     where f.trip_id = p_trip_id
       and f.passenger_id = p_passenger_id
       and f.stripe_payment_intent_id = p_payment_intent_id
  ) then
    return true;
  end if;

  if not exists (
    select 1 from public.trips t
     where t.id = p_trip_id and t.passenger_id = p_passenger_id
       and t.status = 'cancellation_pending'
  ) then
    return false;
  end if;

  insert into public.trip_cancellation_fees
    (trip_id, passenger_id, stripe_payment_intent_id, amount_cents, currency, payment_status)
  values (p_trip_id, p_passenger_id, p_payment_intent_id, 500, 'EUR', 'paid');

  update public.trips
     set status = 'cancelled', cancelled_at = now(), updated_at = now()
   where id = p_trip_id and passenger_id = p_passenger_id
     and status = 'cancellation_pending';

  return found;
end;
$$;

create or replace function public.restore_passenger_trip_after_cancellation_failure(
  p_trip_id uuid,
  p_passenger_id uuid,
  p_previous_status text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_previous_status not in ('accepted','driver_arriving') then
    raise exception 'Invalid previous trip status';
  end if;
  update public.trips
     set status = p_previous_status, updated_at = now()
   where id = p_trip_id and passenger_id = p_passenger_id
     and status = 'cancellation_pending';
  return found;
end;
$$;

revoke all on function public.begin_passenger_trip_cancellation(uuid,uuid) from public, anon, authenticated;
revoke all on function public.finish_passenger_trip_cancellation(uuid,uuid,text) from public, anon, authenticated;
revoke all on function public.restore_passenger_trip_after_cancellation_failure(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.begin_passenger_trip_cancellation(uuid,uuid) to service_role;
grant execute on function public.finish_passenger_trip_cancellation(uuid,uuid,text) to service_role;
grant execute on function public.restore_passenger_trip_after_cancellation_failure(uuid,uuid,text) to service_role;

comment on table public.trip_cancellation_fees is
  'Fixed EUR 5 passenger cancellation fees charged after a driver accepts; retained entirely by TAXIYA with no driver transfer.';
