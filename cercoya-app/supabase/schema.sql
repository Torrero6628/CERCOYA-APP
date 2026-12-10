-- CERCOYA initial Supabase schema
-- Run this file in Supabase SQL Editor before enabling registration.

create type public.account_role as enum ('passenger', 'driver');
create type public.service_type as enum ('taxi', 'vtc');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role public.account_role not null,
  full_name text not null,
  phone text,
  city text,
  created_at timestamptz not null default now()
);

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references public.profiles(id) on delete cascade,
  service_type public.service_type not null,
  make text not null,
  model text not null,
  plate_number text not null,
  permit_reference text,
  verification_status text not null default 'pending'
    check (verification_status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  unique (plate_number)
);

create table public.ride_requests (
  id uuid primary key default gen_random_uuid(),
  passenger_id uuid not null references public.profiles(id) on delete cascade,
  service_type public.service_type not null,
  pickup text not null,
  destination text not null,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'in_progress', 'completed', 'cancelled')),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.vehicles enable row level security;
alter table public.ride_requests enable row level security;

create policy "Users can read their own profile"
  on public.profiles for select to authenticated using (id = auth.uid());
create policy "Users can update their own profile"
  on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "Drivers can read their own vehicles"
  on public.vehicles for select to authenticated using (driver_id = auth.uid());
create policy "Drivers can add their own vehicles"
  on public.vehicles for insert to authenticated
  with check (driver_id = auth.uid() and exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.role = 'driver'
  ));
create policy "Drivers can update their own vehicles"
  on public.vehicles for update to authenticated
  using (driver_id = auth.uid()) with check (driver_id = auth.uid());

create policy "Passengers can read their own ride requests"
  on public.ride_requests for select to authenticated using (passenger_id = auth.uid());
create policy "Passengers can create their own ride requests"
  on public.ride_requests for insert to authenticated
  with check (passenger_id = auth.uid() and exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.role = 'passenger'
  ));

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, role, full_name, phone, city)
  values (
    new.id,
    (new.raw_user_meta_data ->> 'role')::public.account_role,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.raw_user_meta_data ->> 'phone',
    new.raw_user_meta_data ->> 'city'
  );

  if new.raw_user_meta_data ->> 'role' = 'driver'
     and nullif(new.raw_user_meta_data ->> 'vehicle_make', '') is not null
     and nullif(new.raw_user_meta_data ->> 'vehicle_model', '') is not null
     and nullif(new.raw_user_meta_data ->> 'plate_number', '') is not null then
    insert into public.vehicles (
      driver_id, service_type, make, model, plate_number, permit_reference
    ) values (
      new.id,
      (new.raw_user_meta_data ->> 'service_type')::public.service_type,
      new.raw_user_meta_data ->> 'vehicle_make',
      new.raw_user_meta_data ->> 'vehicle_model',
      upper(new.raw_user_meta_data ->> 'plate_number'),
      nullif(new.raw_user_meta_data ->> 'permit_reference', '')
    );
  end if;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
