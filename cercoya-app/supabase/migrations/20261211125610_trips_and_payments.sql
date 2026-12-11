-- TAXIYA.ES trip lifecycle and payment ledger.
-- Money is stored in integer cents. Platform commission is recorded at 5%.
-- Payment processing itself is performed later by a trusted server integration.

create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  passenger_id uuid not null references public.profiles (id) on delete restrict,
  assigned_driver_id uuid references public.profiles (id) on delete set null,
  service_type text not null check (service_type in ('taxi', 'vtc')),
  pickup_address text not null,
  destination_address text not null,
  pickup_latitude double precision,
  pickup_longitude double precision,
  destination_latitude double precision,
  destination_longitude double precision,
  status text not null default 'requested'
    check (status in ('requested', 'accepted', 'driver_arriving', 'in_progress', 'completed', 'cancelled')),
  currency text not null default 'EUR' check (currency = 'EUR'),
  quoted_fare_cents integer check (quoted_fare_cents is null or quoted_fare_cents >= 0),
  final_fare_cents integer check (final_fare_cents is null or final_fare_cents >= 0),
  platform_fee_cents integer check (platform_fee_cents is null or platform_fee_cents >= 0),
  driver_payout_cents integer check (driver_payout_cents is null or driver_payout_cents >= 0),
  requested_at timestamptz not null default now(),
  accepted_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (pickup_latitude is null or pickup_latitude between -90 and 90),
  check (destination_latitude is null or destination_latitude between -90 and 90),
  check (pickup_longitude is null or pickup_longitude between -180 and 180),
  check (destination_longitude is null or destination_longitude between -180 and 180),
  check (
    final_fare_cents is null
    or (
      platform_fee_cents is not null
      and driver_payout_cents is not null
      and platform_fee_cents + driver_payout_cents = final_fare_cents
    )
  )
);

create index if not exists trips_passenger_created_idx
  on public.trips (passenger_id, created_at desc);
create index if not exists trips_driver_status_idx
  on public.trips (assigned_driver_id, status);
create index if not exists trips_dispatch_idx
  on public.trips (service_type, status, requested_at)
  where status = 'requested';

create table if not exists public.trip_payments (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null unique references public.trips (id) on delete restrict,
  passenger_id uuid not null references public.profiles (id) on delete restrict,
  driver_id uuid references public.profiles (id) on delete set null,
  currency text not null default 'EUR' check (currency = 'EUR'),
  amount_cents integer not null check (amount_cents >= 0),
  platform_fee_cents integer not null check (platform_fee_cents >= 0),
  driver_payout_cents integer not null check (driver_payout_cents >= 0),
  commission_bps integer not null default 500 check (commission_bps = 500),
  payment_status text not null default 'pending'
    check (payment_status in ('pending', 'authorized', 'paid', 'failed', 'refunded')),
  payment_provider text,
  provider_payment_id text unique,
  paid_at timestamptz,
  refunded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (platform_fee_cents + driver_payout_cents = amount_cents),
  check (platform_fee_cents = round(amount_cents::numeric * commission_bps / 10000)::integer)
);

create index if not exists trip_payments_passenger_created_idx
  on public.trip_payments (passenger_id, created_at desc);
create index if not exists trip_payments_driver_created_idx
  on public.trip_payments (driver_id, created_at desc);

alter table public.trips enable row level security;
alter table public.trip_payments enable row level security;

-- Passengers may create and read only their own trip requests.
drop policy if exists "Passengers can create their own trips" on public.trips;
create policy "Passengers can create their own trips"
  on public.trips for insert to authenticated
  with check (
    auth.uid() = passenger_id
    and assigned_driver_id is null
    and status = 'requested'
    and accepted_at is null
    and completed_at is null
    and cancelled_at is null
    and final_fare_cents is null
    and platform_fee_cents is null
    and driver_payout_cents is null
  );

drop policy if exists "Trip participants can read their trips" on public.trips;
create policy "Trip participants can read their trips"
  on public.trips for select to authenticated
  using (auth.uid() = passenger_id or auth.uid() = assigned_driver_id);

-- No client update/delete policy: dispatch, status transitions and fare settlement
-- must be performed by trusted server-side code after authorization checks.

drop policy if exists "Payment participants can read their payments" on public.trip_payments;
create policy "Payment participants can read their payments"
  on public.trip_payments for select to authenticated
  using (auth.uid() = passenger_id or auth.uid() = driver_id);

-- Payment rows are intentionally not writable by client sessions. A trusted
-- server integration must create/update them after verifying provider events.

grant select, insert on public.trips to authenticated;
grant select on public.trip_payments to authenticated;

comment on table public.trips is
  'TAXIYA.ES trip requests and lifecycle. Client users cannot assign drivers or alter trip status.';
comment on table public.trip_payments is
  'TAXIYA.ES payment ledger. Commission is fixed at 500 basis points (5%); writes require trusted server code.';
