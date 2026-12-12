-- TAXIYA-APP production repair:
-- Restore the server-only Supabase service role's required table privileges.
-- The service-role key must remain server-side and must never be exposed to browsers.
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant usage, select, update on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

alter default privileges for role postgres in schema public
  grant all privileges on tables to service_role;
alter default privileges for role postgres in schema public
  grant usage, select, update on sequences to service_role;
alter default privileges for role postgres in schema public
  grant execute on functions to service_role;

-- The authoritative application settlement uses 10% (1000 basis points).
-- Keep legacy paid rows untouched; this only fixes defaults for new records.
alter table public.trips
  alter column platform_commission_percent set default 10;
alter table public.trip_payments
  alter column commission_percent set default 10,
  alter column commission_bps set default 1000;

-- Private driver-document bucket. Files are isolated by the first folder
-- segment (the authenticated driver's UUID); server-side review uses service_role.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'taxiya-driver-documents',
  'taxiya-driver-documents',
  false,
  10485760,
  array['application/pdf','image/jpeg','image/png','image/webp']
)
on conflict (id) do update
set name = excluded.name,
    public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "TAXIYA drivers upload own documents" on storage.objects;
create policy "TAXIYA drivers upload own documents"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'taxiya-driver-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "TAXIYA drivers read own documents" on storage.objects;
create policy "TAXIYA drivers read own documents"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'taxiya-driver-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- These internal tables intentionally remain unavailable to client roles.
-- Explicit deny policies document that intent; server functions use definer
-- privileges and trusted backend code uses the server-only service role.
drop policy if exists "TAXIYA deny client taximeter devices" on public.taximeter_devices;
create policy "TAXIYA deny client taximeter devices"
  on public.taximeter_devices for all to anon, authenticated
  using (false) with check (false);

drop policy if exists "TAXIYA deny client taximeter readings" on public.taximeter_readings;
create policy "TAXIYA deny client taximeter readings"
  on public.taximeter_readings for all to anon, authenticated
  using (false) with check (false);

drop policy if exists "TAXIYA deny client cancellation fee ledger" on public.trip_cancellation_fees;
create policy "TAXIYA deny client cancellation fee ledger"
  on public.trip_cancellation_fees for all to anon, authenticated
  using (false) with check (false);

-- Cover the foreign keys identified by the production performance advisor.
create index if not exists taximeter_devices_active_trip_id_idx
  on public.taximeter_devices (active_trip_id);
create index if not exists taximeter_readings_vehicle_id_idx
  on public.taximeter_readings (vehicle_id);

comment on table public.documents is
  'Private driver and vehicle compliance documents. Binary files live in the private taxiya-driver-documents Storage bucket; review operations are server-side only.';
