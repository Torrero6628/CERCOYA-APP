-- Clean-room database integration assertions.
-- Executed after replaying every committed migration into a fresh local Supabase.

do $$
declare
  missing_table text;
  unsafe_table text;
  bad_function text;
  commission_default text;
begin
  select required.name into missing_table
  from (values
    ('profiles'), ('vehicles'), ('documents'), ('trips'),
    ('trip_payments'), ('trip_driver_offers'), ('vehicle_locations'),
    ('taximeter_devices'), ('taximeter_readings')
  ) as required(name)
  where to_regclass('public.' || required.name) is null
  limit 1;

  if missing_table is not null then
    raise exception 'Missing required public table after migrations: %', missing_table;
  end if;

  select c.relname into unsafe_table
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind = 'r'
    and c.relrowsecurity = false
  limit 1;

  if unsafe_table is not null then
    raise exception 'RLS is disabled on exposed public table: %', unsafe_table;
  end if;

  select p.proname into bad_function
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.prosecdef
    and has_function_privilege('anon', p.oid, 'execute')
  limit 1;

  if bad_function is not null then
    raise exception 'SECURITY DEFINER function is executable by anon: %', bad_function;
  end if;

  select p.proname into bad_function
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.prosecdef
    and has_function_privilege('authenticated', p.oid, 'execute')
    and position('auth.uid()' in lower(pg_get_functiondef(p.oid))) = 0
  limit 1;

  if bad_function is not null then
    raise exception 'Authenticated SECURITY DEFINER function lacks auth.uid() ownership check: %', bad_function;
  end if;

  if has_function_privilege('anon', 'public.update_driver_trip_location(uuid,double precision,double precision)', 'execute') then
    raise exception 'Trip GPS update RPC must not be executable by anon';
  end if;

  if not has_function_privilege('authenticated', 'public.update_driver_trip_location(uuid,double precision,double precision)', 'execute') then
    raise exception 'Authenticated drivers must retain access to the trip GPS update RPC';
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.trip_payments'::regclass
      and conname = 'trip_payments_fee_split_check'
      and convalidated
  ) then
    raise exception 'Validated 10 percent payment split constraint is missing';
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.vehicles'::regclass
      and conname = 'vehicles_service_province_es_check'
      and convalidated
  ) then
    raise exception 'Validated Spanish vehicle province constraint is missing';
  end if;

  if not exists (
    select 1 from storage.buckets
    where id = 'taxiya-driver-documents'
      and public = false
      and file_size_limit = 10485760
  ) then
    raise exception 'Private driver-document bucket or 10 MiB limit is missing';
  end if;

  select column_default into commission_default
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'trip_payments'
    and column_name = 'commission_bps';

  if commission_default is null or commission_default !~ '1000' then
    raise exception 'trip_payments commission_bps default is not 1000: %', commission_default;
  end if;

  if not exists (
    select 1 from pg_proc
    where oid = to_regprocedure('public.update_my_vehicle_location(uuid,double precision,double precision)')
  ) then
    raise exception 'Driver GPS update RPC is missing';
  end if;

  if not exists (
    select 1 from pg_proc
    where oid = to_regprocedure('public.find_nearest_available_drivers(uuid,integer,integer)')
  ) then
    raise exception 'GPS dispatch RPC is missing';
  end if;

  if has_function_privilege('authenticated', 'public.find_nearest_available_drivers(uuid,integer,integer)', 'execute')
     or has_function_privilege('anon', 'public.find_nearest_available_drivers(uuid,integer,integer)', 'execute') then
    raise exception 'Internal GPS dispatch RPC is exposed to client roles';
  end if;
end;
$$;
