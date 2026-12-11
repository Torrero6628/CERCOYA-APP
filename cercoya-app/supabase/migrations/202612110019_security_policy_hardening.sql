-- TAXIYA-APP post-deployment security hardening.
-- Keep trigger-only SECURITY DEFINER functions non-callable by API roles.
revoke all on function public.handle_new_taxiya_user() from public, anon, authenticated;
revoke all on function public.dispatch_after_trip_request() from public, anon, authenticated;

-- Passenger inserts are restricted at the SQL privilege layer to booking fields.
-- Assignment, lifecycle, timestamps, fare and settlement fields remain server-owned.
drop policy if exists "Passengers can create their own trips" on public.trips;
create policy "Passengers can create their own trips"
  on public.trips for insert to authenticated
  with check (
    auth.uid() = passenger_id
    and assigned_driver_id is null
    and assigned_vehicle_id is null
    and status = 'requested'
    and pickup_latitude is not null
    and pickup_longitude is not null
    and pickup_province is not null
    and accepted_at is null
    and completed_at is null
    and cancelled_at is null
    and quoted_fare_cents is null
    and final_fare_cents is null
    and platform_fee_cents is null
    and driver_payout_cents is null
  );

revoke insert on public.trips from authenticated;
grant insert (
  passenger_id,
  service_type,
  pickup_address,
  destination_address,
  pickup_latitude,
  pickup_longitude,
  pickup_province,
  pickup_autonomous_community
) on public.trips to authenticated;

-- Drivers only see requests their own approved, online, free vehicle can
-- legally and physically accept: same Taxi/VTC type, same province, fresh GPS,
-- within 25 km, and no existing active trip for that driver.
drop policy if exists "Available verified drivers can view matching requests" on public.trips;
create policy "Available verified drivers can view matching requests"
  on public.trips for select to authenticated
  using (
    status = 'requested'
    and assigned_driver_id is null
    and assigned_vehicle_id is null
    and pickup_latitude is not null
    and pickup_longitude is not null
    and pickup_province is not null
    and exists (
      select 1
      from public.profiles p
      join public.vehicles v on v.driver_id = p.id
      join public.vehicle_locations l on l.vehicle_id = v.id and l.driver_id = v.driver_id
      where p.id = auth.uid()
        and p.role = 'driver'
        and v.service_type = trips.service_type
        and v.verification_status = 'approved'
        and v.is_online = true
        and v.is_available = true
        and v.service_province is not null
        and lower(trim(v.service_province)) = lower(trim(trips.pickup_province))
        and l.updated_at >= now() - interval '120 seconds'
        and not exists (
          select 1 from public.trips active
          where active.assigned_driver_id = p.id
            and active.status in ('accepted','driver_arriving','in_progress')
        )
        and 6371000 * 2 * asin(sqrt(
          power(sin(radians((l.latitude - trips.pickup_latitude) / 2)), 2)
          + cos(radians(trips.pickup_latitude)) * cos(radians(l.latitude))
          * power(sin(radians((l.longitude - trips.pickup_longitude) / 2)), 2)
        )) <= 25000
    )
  );

comment on policy "Passengers can create their own trips" on public.trips is
  'Passenger may insert only a GPS- and province-qualified request; driver/vehicle assignment, status, timestamps and fare fields are server-owned.';
comment on policy "Available verified drivers can view matching requests" on public.trips is
  'Only drivers with an approved online available vehicle, matching legal province and fresh GPS within 25 km can read an open request.';
