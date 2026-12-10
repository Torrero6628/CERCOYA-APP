-- CERCOYA registration migration.
-- This extends the existing CERCOYA_clean_supabase_setup.sql schema.
-- It does NOT recreate or drop profiles, vehicles, rides, documents, or payments.
-- Safe to run more than once.

begin;

alter table public.profiles
  add column if not exists city text;

-- Replace the existing Auth trigger function while preserving the original
-- table names, role model, and vehicle columns used by CERCOYA.
create or replace function public.cercoya_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  account_role text;
  requested_service text;
begin
  -- Public signup may create passenger or driver accounts, never admins.
  account_role := case
    when new.raw_user_meta_data ->> 'role' = 'driver' then 'driver'
    else 'passenger'
  end;

  insert into public.profiles (id, full_name, email, phone, role, city)
  values (
    new.id,
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    new.email,
    nullif(trim(new.raw_user_meta_data ->> 'phone'), ''),
    account_role,
    nullif(trim(new.raw_user_meta_data ->> 'city'), '')
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = coalesce(public.profiles.full_name, excluded.full_name),
        phone = coalesce(public.profiles.phone, excluded.phone),
        city = coalesce(public.profiles.city, excluded.city),
        role = excluded.role,
        updated_at = now();

  -- Save the driver's first vehicle in the same Auth signup transaction.
  if account_role = 'driver'
     and nullif(trim(new.raw_user_meta_data ->> 'vehicle_make'), '') is not null
     and nullif(trim(new.raw_user_meta_data ->> 'vehicle_model'), '') is not null
     and nullif(trim(new.raw_user_meta_data ->> 'plate_number'), '') is not null then

    requested_service := case
      when new.raw_user_meta_data ->> 'service_type' = 'vtc' then 'vtc'
      else 'taxi'
    end;

    insert into public.vehicles (
      owner_id,
      category,
      make,
      model,
      license_plate,
      permit_number,
      permit_status,
      is_available,
      is_active
    )
    values (
      new.id,
      requested_service,
      nullif(trim(new.raw_user_meta_data ->> 'vehicle_make'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'vehicle_model'), ''),
      upper(trim(new.raw_user_meta_data ->> 'plate_number')),
      nullif(trim(new.raw_user_meta_data ->> 'permit_reference'), ''),
      'pending',
      false,
      false
    )
    on conflict (license_plate) do nothing;
  end if;

  return new;
end;
$$;

-- Keep exactly one registration trigger attached to Supabase Auth.
drop trigger if exists on_auth_user_created on auth.users;
drop trigger if exists cercoya_on_auth_user_created on auth.users;
create trigger cercoya_on_auth_user_created
after insert on auth.users
for each row execute function public.cercoya_handle_new_user();

commit;
