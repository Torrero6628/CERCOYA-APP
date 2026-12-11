-- TAXIYA-APP preflight: reconcile the existing empty legacy schema before
-- the canonical migrations (202612100001 onward) are applied.
-- This migration preserves existing records and foreign-key relationships.
-- The live project was audited first: all legacy application tables currently
-- contain zero rows. The renames below are therefore safe and retain any
-- future data if this script is applied to an already populated environment.

do $$
begin
  -- Rename legacy tables in place so their dependent foreign keys follow them.
  if to_regclass('public.trips') is null and to_regclass('public.rides') is not null then
    alter table public.rides rename to trips;
  end if;
  if to_regclass('public.trip_payments') is null and to_regclass('public.payments') is not null then
    alter table public.payments rename to trip_payments;
  end if;

  -- Normalize the legacy vehicle column names used by TAXIYA-APP.
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='vehicles' and column_name='owner_id')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='vehicles' and column_name='driver_id') then
    alter table public.vehicles rename column owner_id to driver_id;
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='vehicles' and column_name='category')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='vehicles' and column_name='service_type') then
    alter table public.vehicles rename column category to service_type;
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='vehicles' and column_name='license_plate')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='vehicles' and column_name='plate_number') then
    alter table public.vehicles rename column license_plate to plate_number;
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='vehicles' and column_name='permit_number')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='vehicles' and column_name='permit_reference') then
    alter table public.vehicles rename column permit_number to permit_reference;
  end if;
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='vehicles' and column_name='permit_status')
     and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='vehicles' and column_name='verification_status') then
    alter table public.vehicles rename column permit_status to verification_status;
  end if;

  -- Normalize legacy trip column names.
  if to_regclass('public.trips') is not null then
    if exists (select 1 from information_schema.columns where table_schema='public' and table_name='trips' and column_name='driver_id')
       and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='trips' and column_name='assigned_driver_id') then
      alter table public.trips rename column driver_id to assigned_driver_id;
    end if;
    if exists (select 1 from information_schema.columns where table_schema='public' and table_name='trips' and column_name='vehicle_id')
       and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='trips' and column_name='assigned_vehicle_id') then
      alter table public.trips rename column vehicle_id to assigned_vehicle_id;
    end if;
    if exists (select 1 from information_schema.columns where table_schema='public' and table_name='trips' and column_name='pickup_lat')
       and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='trips' and column_name='pickup_latitude') then
      alter table public.trips rename column pickup_lat to pickup_latitude;
    end if;
    if exists (select 1 from information_schema.columns where table_schema='public' and table_name='trips' and column_name='pickup_lon')
       and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='trips' and column_name='pickup_longitude') then
      alter table public.trips rename column pickup_lon to pickup_longitude;
    end if;
    if exists (select 1 from information_schema.columns where table_schema='public' and table_name='trips' and column_name='destination_lat')
       and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='trips' and column_name='destination_latitude') then
      alter table public.trips rename column destination_lat to destination_latitude;
    end if;
    if exists (select 1 from information_schema.columns where table_schema='public' and table_name='trips' and column_name='destination_lon')
       and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='trips' and column_name='destination_longitude') then
      alter table public.trips rename column destination_lon to destination_longitude;
    end if;
    if exists (select 1 from information_schema.columns where table_schema='public' and table_name='trips' and column_name='estimated_fare_cents')
       and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='trips' and column_name='quoted_fare_cents') then
      alter table public.trips rename column estimated_fare_cents to quoted_fare_cents;
    end if;
  end if;

  -- Normalize legacy payment column names after the table rename.
  if to_regclass('public.trip_payments') is not null then
    if exists (select 1 from information_schema.columns where table_schema='public' and table_name='trip_payments' and column_name='ride_id')
       and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='trip_payments' and column_name='trip_id') then
      alter table public.trip_payments rename column ride_id to trip_id;
    end if;
    if exists (select 1 from information_schema.columns where table_schema='public' and table_name='trip_payments' and column_name='provider')
       and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='trip_payments' and column_name='payment_provider') then
      alter table public.trip_payments rename column provider to payment_provider;
    end if;
    if exists (select 1 from information_schema.columns where table_schema='public' and table_name='trip_payments' and column_name='status')
       and not exists (select 1 from information_schema.columns where table_schema='public' and table_name='trip_payments' and column_name='payment_status') then
      alter table public.trip_payments rename column status to payment_status;
    end if;
  end if;
end;
$$;

-- Profiles: retain the existing auth.users foreign key and profile IDs.
alter table public.profiles
  add column if not exists city text;
update public.profiles set city = 'España' where city is null or btrim(city) = '';
update public.profiles set full_name = 'Usuario' where full_name is null or btrim(full_name) = '';
alter table public.profiles alter column city set default 'España';
alter table public.profiles alter column city set not null;
alter table public.profiles alter column full_name set default 'Usuario';
alter table public.profiles alter column full_name set not null;

-- Vehicles: add missing canonical fields, retain old auxiliary columns.
alter table public.vehicles
  add column if not exists make text,
  add column if not exists model text,
  add column if not exists permit_reference text,
  add column if not exists verification_status text,
  add column if not exists is_online boolean not null default false,
  add column if not exists service_area text,
  add column if not exists service_province text,
  add column if not exists service_autonomous_community text;

update public.vehicles
   set make = coalesce(nullif(btrim(make), ''), 'Unknown'),
       model = coalesce(nullif(btrim(model), ''), 'Unknown'),
       verification_status = coalesce(verification_status, 'pending'),
       is_online = coalesce(is_online, is_available, false);

alter table public.vehicles alter column make set not null;
alter table public.vehicles alter column plate_number set not null;
alter table public.vehicles alter column model set not null;
alter table public.vehicles alter column verification_status set default 'pending';
alter table public.vehicles alter column verification_status set not null;
alter table public.vehicles alter column is_available set default false;

alter table public.vehicles drop constraint if exists vehicles_category_check;
alter table public.vehicles drop constraint if exists vehicles_permit_status_check;
alter table public.vehicles drop constraint if exists vehicles_license_plate_key;
alter table public.vehicles drop constraint if exists vehicles_service_type_check;
alter table public.vehicles drop constraint if exists vehicles_verification_status_check;
alter table public.vehicles drop constraint if exists vehicles_owner_id_fkey;

alter table public.vehicles
  add constraint vehicles_service_type_check check (service_type in ('taxi','vtc')),
  add constraint vehicles_verification_status_check check (verification_status in ('pending','approved','rejected','suspended'));
alter table public.vehicles add constraint vehicles_driver_id_fkey foreign key (driver_id) references public.profiles(id) on delete cascade;

create unique index if not exists vehicles_plate_number_unique
  on public.vehicles (upper(plate_number));
create index if not exists vehicles_driver_id_idx on public.vehicles (driver_id);

-- Trips: preserve ride IDs and relationship values while extending the schema.
alter table public.trips
  add column if not exists service_type text,
  add column if not exists pickup_latitude double precision,
  add column if not exists pickup_longitude double precision,
  add column if not exists destination_latitude double precision,
  add column if not exists destination_longitude double precision,
  add column if not exists quoted_fare_cents integer,
  add column if not exists final_fare_cents integer,
  add column if not exists platform_fee_cents integer,
  add column if not exists driver_payout_cents integer,
  add column if not exists requested_at timestamptz,
  add column if not exists accepted_at timestamptz,
  add column if not exists completed_at timestamptz,
  add column if not exists cancelled_at timestamptz;

update public.trips
   set requested_at = coalesce(requested_at, created_at, now()),
       service_type = coalesce(service_type, 'taxi'),
       platform_fee_cents = case when final_fare_cents is not null then round(final_fare_cents::numeric * 0.05)::integer else platform_fee_cents end,
       driver_payout_cents = case when final_fare_cents is not null then final_fare_cents - round(final_fare_cents::numeric * 0.05)::integer else driver_payout_cents end;

alter table public.trips alter column service_type set not null;
alter table public.trips alter column requested_at set default now();
alter table public.trips alter column requested_at set not null;

alter table public.trips drop constraint if exists rides_status_check;
alter table public.trips drop constraint if exists trips_service_type_check;
alter table public.trips drop constraint if exists trips_currency_check;
alter table public.trips drop constraint if exists trips_final_fare_split_check;
alter table public.trips drop constraint if exists trips_status_check;
alter table public.trips drop constraint if exists trips_pickup_latitude_check;
alter table public.trips drop constraint if exists trips_pickup_longitude_check;
alter table public.trips drop constraint if exists trips_destination_latitude_check;
alter table public.trips drop constraint if exists trips_destination_longitude_check;
alter table public.trips drop constraint if exists trips_fare_nonnegative_check;

alter table public.trips
  add constraint trips_service_type_check check (service_type in ('taxi','vtc')),
  add constraint trips_currency_check check (currency = 'EUR'),
  add constraint trips_status_check check (status in ('requested','accepted','driver_arriving','in_progress','completed','cancelled')),
  add constraint trips_pickup_latitude_check check (pickup_latitude is null or pickup_latitude between -90 and 90),
  add constraint trips_pickup_longitude_check check (pickup_longitude is null or pickup_longitude between -180 and 180),
  add constraint trips_destination_latitude_check check (destination_latitude is null or destination_latitude between -90 and 90),
  add constraint trips_destination_longitude_check check (destination_longitude is null or destination_longitude between -180 and 180),
  add constraint trips_fare_nonnegative_check check ((quoted_fare_cents is null or quoted_fare_cents >= 0) and (final_fare_cents is null or final_fare_cents >= 0) and (platform_fee_cents is null or platform_fee_cents >= 0) and (driver_payout_cents is null or driver_payout_cents >= 0)),
  add constraint trips_final_fare_split_check check (
    final_fare_cents is null or
    (platform_fee_cents is not null and driver_payout_cents is not null
     and platform_fee_cents + driver_payout_cents = final_fare_cents)
  );

-- Replace legacy foreign keys with the canonical deletion behavior.
alter table public.trips drop constraint if exists rides_driver_id_fkey;
alter table public.trips drop constraint if exists rides_vehicle_id_fkey;
alter table public.trips drop constraint if exists rides_passenger_id_fkey;
alter table public.trips
  add constraint trips_assigned_driver_id_fkey foreign key (assigned_driver_id) references public.profiles(id) on delete set null,
  add constraint trips_assigned_vehicle_id_fkey foreign key (assigned_vehicle_id) references public.vehicles(id) on delete set null,
  add constraint trips_passenger_id_fkey foreign key (passenger_id) references public.profiles(id) on delete restrict;

create index if not exists trips_passenger_created_idx on public.trips (passenger_id, created_at desc);
create index if not exists trips_driver_status_idx on public.trips (assigned_driver_id, status);
create index if not exists trips_dispatch_idx on public.trips (service_type, status, requested_at) where status = 'requested';
create unique index if not exists trips_one_active_trip_per_vehicle on public.trips (assigned_vehicle_id)
  where assigned_vehicle_id is not null and status in ('accepted','driver_arriving','in_progress');
create unique index if not exists trips_one_active_trip_per_driver on public.trips (assigned_driver_id)
  where assigned_driver_id is not null and status in ('accepted','driver_arriving','in_progress');

-- Payment ledger: preserve provider IDs and amounts, then add exact 5% settlement fields.
alter table public.trip_payments
  add column if not exists platform_fee_cents integer,
  add column if not exists driver_payout_cents integer,
  add column if not exists commission_bps integer,
  add column if not exists paid_at timestamptz,
  add column if not exists refunded_at timestamptz,
  add column if not exists stripe_checkout_session_id text;

update public.trip_payments
   set commission_bps = coalesce(commission_bps, 500),
       platform_fee_cents = coalesce(platform_fee_cents, round(amount_cents::numeric * 0.05)::integer),
       driver_payout_cents = coalesce(driver_payout_cents, amount_cents - round(amount_cents::numeric * 0.05)::integer),
       payment_provider = coalesce(payment_provider, 'stripe'),
       payment_status = case payment_status
         when 'requires_action' then 'authorized'
         when 'cancelled' then 'failed'
         else coalesce(payment_status, 'pending')
       end;

alter table public.trip_payments alter column platform_fee_cents set not null;
alter table public.trip_payments alter column driver_payout_cents set not null;
alter table public.trip_payments alter column commission_bps set default 500;
alter table public.trip_payments alter column commission_bps set not null;

alter table public.trip_payments drop constraint if exists payments_status_check;
alter table public.trip_payments drop constraint if exists trip_payments_payment_status_check;
alter table public.trip_payments drop constraint if exists trip_payments_fee_split_check;
alter table public.trip_payments
  add constraint trip_payments_payment_status_check check (payment_status in ('pending','authorized','paid','failed','refunded')),
  add constraint trip_payments_fee_split_check check (
    platform_fee_cents + driver_payout_cents = amount_cents
    and platform_fee_cents = round(amount_cents::numeric * commission_bps / 10000)::integer
    and commission_bps = 500
  );

alter table public.trip_payments drop constraint if exists payments_ride_id_fkey;
alter table public.trip_payments drop constraint if exists payments_ride_id_key;
alter table public.trip_payments drop constraint if exists payments_passenger_id_fkey;
alter table public.trip_payments drop constraint if exists payments_driver_id_fkey;
alter table public.trip_payments
  add constraint trip_payments_trip_id_fkey foreign key (trip_id) references public.trips(id) on delete restrict,
  add constraint trip_payments_passenger_id_fkey foreign key (passenger_id) references public.profiles(id) on delete restrict,
  add constraint trip_payments_driver_id_fkey foreign key (driver_id) references public.profiles(id) on delete set null;

create unique index if not exists trip_payments_trip_id_unique on public.trip_payments (trip_id);
create unique index if not exists trip_payments_provider_payment_id_unique on public.trip_payments (provider_payment_id) where provider_payment_id is not null;
create unique index if not exists trip_payments_stripe_checkout_session_unique on public.trip_payments (stripe_checkout_session_id) where stripe_checkout_session_id is not null;
create index if not exists trip_payments_passenger_created_idx on public.trip_payments (passenger_id, created_at desc);
create index if not exists trip_payments_driver_created_idx on public.trip_payments (driver_id, created_at desc);

-- Store the driver Stripe account ID without exposing secret credentials.
alter table public.profiles add column if not exists stripe_account_id text;
create unique index if not exists profiles_stripe_account_id_unique on public.profiles (stripe_account_id) where stripe_account_id is not null;

-- Revoke all client table privileges on the pre-existing schema. Canonical
-- migrations below grant only the exact SELECT/INSERT permissions they need.
revoke all on public.profiles, public.vehicles, public.trips, public.trip_payments,
  public.documents, public."Profiles", public."Profiles 1"
from anon, authenticated;

-- Existing ad-hoc tables are not part of the application. Keep their contents,
-- but ensure they remain inaccessible while they await a deliberate migration.
alter table public."Profiles" alter column id set not null;
alter table public."Profiles" add constraint "Profiles_pkey" primary key (id);
drop policy if exists taxiya_legacy_deny_all on public."Profiles";
create policy taxiya_legacy_deny_all on public."Profiles" for all to anon, authenticated using (false) with check (false);
drop policy if exists taxiya_legacy_deny_all on public."Profiles 1";
create policy taxiya_legacy_deny_all on public."Profiles 1" for all to anon, authenticated using (false) with check (false);
drop policy if exists taxiya_legacy_deny_all on public.documents;
create policy taxiya_legacy_deny_all on public.documents for all to anon, authenticated using (false) with check (false);

comment on table public.trips is 'TAXIYA-APP trips, reconciled from the legacy rides table without dropping records.';
comment on table public.trip_payments is 'TAXIYA-APP payment ledger, reconciled from the legacy payments table without dropping records.';
comment on table public.documents is 'Legacy document storage metadata; client access is denied until a dedicated review workflow is deployed.';
