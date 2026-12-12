-- CI-only empty-project bootstrap.
-- Recreates the minimum legacy tables that existed in the first production
-- Supabase project before TAXIYA's reconciliation migration was introduced.
-- This file is copied into the migration directory only inside GitHub Actions;
-- it is never deployed to the production project.

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'passenger' check (role in ('passenger','driver')),
  full_name text not null default 'Usuario',
  phone text,
  city text not null default 'España',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null,
  service_type text not null check (service_type in ('taxi','vtc')),
  plate_number text not null,
  is_available boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  passenger_id uuid not null,
  assigned_driver_id uuid,
  assigned_vehicle_id uuid,
  service_type text not null default 'taxi',
  pickup_address text not null default 'Unknown',
  destination_address text not null default 'Unknown',
  status text not null default 'requested',
  currency text not null default 'EUR',
  final_fare_cents integer,
  platform_commission_percent numeric not null default 10,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.trip_payments (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null,
  passenger_id uuid not null,
  driver_id uuid,
  currency text not null default 'EUR',
  amount_cents integer not null default 0,
  commission_percent numeric not null default 10,
  payment_provider text,
  provider_payment_id text,
  payment_status text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  vehicle_id uuid,
  document_type text not null,
  storage_path text,
  review_status text not null default 'pending',
  review_notes text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  reviewed_by uuid
);

create table public."Profiles" (id uuid);
create table public."Profiles 1" (id uuid);
