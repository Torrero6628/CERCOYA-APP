-- TAXIYA.ES initial account and vehicle schema.
-- Apply once in the Supabase SQL Editor. This migration is not active until applied.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'passenger'
    check (role in ('passenger', 'driver')),
  full_name text not null,
  phone text,
  city text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.vehicles (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references public.profiles (id) on delete cascade,
  service_type text not null
    check (service_type in ('taxi', 'vtc')),
  make text not null,
  model text not null,
  plate_number text not null,
  permit_reference text,
  verification_status text not null default 'pending'
    check (verification_status in ('pending', 'approved', 'rejected', 'suspended')),
  is_available boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists vehicles_plate_number_unique
  on public.vehicles (upper(plate_number));

create index if not exists vehicles_driver_id_idx
  on public.vehicles (driver_id);

create index if not exists vehicles_matching_status_idx
  on public.vehicles (service_type, verification_status, is_available);

alter table public.profiles enable row level security;
alter table public.vehicles enable row level security;

-- A signed-in user can read only their own profile and vehicles.
-- No client-side policy allows users to change their role, vehicle approval,
-- or availability. Those operations require trusted server-side workflows.
drop policy if exists "Users can read their own profile" on public.profiles;
create policy "Users can read their own profile"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists "Drivers can read their own vehicles" on public.vehicles;
create policy "Drivers can read their own vehicles"
  on public.vehicles
  for select
  to authenticated
  using (auth.uid() = driver_id);

grant select on public.profiles to authenticated;
grant select on public.vehicles to authenticated;

create or replace function public.handle_new_taxiya_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  user_role text;
  vehicle_service text;
  vehicle_make text;
  vehicle_model text;
  vehicle_plate text;
begin
  user_role := case
    when new.raw_user_meta_data ->> 'role' = 'driver' then 'driver'
    else 'passenger'
  end;

  insert into public.profiles (id, role, full_name, phone, city)
  values (
    new.id,
    user_role,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), 'Usuario'),
    nullif(trim(new.raw_user_meta_data ->> 'phone'), ''),
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'city'), ''), 'España')
  )
  on conflict (id) do nothing;

  if user_role = 'driver' then
    vehicle_service := new.raw_user_meta_data ->> 'service_type';
    vehicle_make := nullif(trim(new.raw_user_meta_data ->> 'vehicle_make'), '');
    vehicle_model := nullif(trim(new.raw_user_meta_data ->> 'vehicle_model'), '');
    vehicle_plate := nullif(upper(trim(new.raw_user_meta_data ->> 'plate_number')), '');

    if vehicle_service not in ('taxi', 'vtc')
       or vehicle_make is null
       or vehicle_model is null
       or vehicle_plate is null then
      raise exception 'Driver registration requires a valid service type and vehicle details';
    end if;

    insert into public.vehicles (
      driver_id,
      service_type,
      make,
      model,
      plate_number,
      permit_reference,
      verification_status,
      is_available
    )
    values (
      new.id,
      vehicle_service,
      vehicle_make,
      vehicle_model,
      vehicle_plate,
      nullif(trim(new.raw_user_meta_data ->> 'permit_reference'), ''),
      'pending',
      false
    );
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_taxiya on auth.users;
create trigger on_auth_user_created_taxiya
  after insert on auth.users
  for each row execute procedure public.handle_new_taxiya_user();

comment on table public.profiles is
  'TAXIYA.ES user profiles. Role is assigned from trusted signup metadata and is not client-editable.';
comment on table public.vehicles is
  'TAXIYA.ES registered vehicles. New vehicles require verification and are unavailable by default.';
comment on column public.vehicles.verification_status is
  'Only a trusted administrative workflow may approve, reject, or suspend a vehicle.';
comment on column public.vehicles.is_available is
  'Availability is controlled by a trusted driver workflow, not direct client table writes.';
