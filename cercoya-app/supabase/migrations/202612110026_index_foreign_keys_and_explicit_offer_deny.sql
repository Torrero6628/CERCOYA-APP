-- TAXIYA-APP: cover foreign keys and make the offers table's deny-by-default RLS explicit.
-- SECURITY DEFINER RPCs owned by the database owner continue to access offers;
-- browser roles receive no direct row access.
drop policy if exists "No direct access to driver offers" on public.trip_driver_offers;
create policy "No direct access to driver offers"
  on public.trip_driver_offers
  for all
  to anon, authenticated
  using (false)
  with check (false);

create index if not exists documents_owner_id_idx
  on public.documents (owner_id);
create index if not exists documents_vehicle_id_idx
  on public.documents (vehicle_id)
  where vehicle_id is not null;
create index if not exists trip_driver_offers_vehicle_id_idx
  on public.trip_driver_offers (vehicle_id);
