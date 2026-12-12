-- Avoid re-running the global dispatcher on every driver GPS heartbeat or offer poll.
-- Dispatch only when a vehicle obtains a fresh location after being offline/stale.
create or replace function public.update_my_vehicle_location(
  p_vehicle_id uuid,
  p_latitude double precision,
  p_longitude double precision
)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  current_driver uuid := auth.uid();
  had_fresh_location boolean := false;
  location_saved boolean := false;
begin
  if current_driver is null then
    raise exception 'Authentication required';
  end if;

  if p_latitude is null or p_latitude not between 35 and 44
     or p_longitude is null or p_longitude not between -10 and 5 then
    raise exception 'GPS coordinates are outside TAXIYA launch territory';
  end if;

  select exists (
    select 1
      from public.vehicle_locations l
     where l.vehicle_id = p_vehicle_id
       and l.driver_id = current_driver
       and l.updated_at >= now() - interval '120 seconds'
  ) into had_fresh_location;

  insert into public.vehicle_locations (vehicle_id, driver_id, latitude, longitude, updated_at)
  select v.id, current_driver, p_latitude, p_longitude, now()
    from public.vehicles v
    join public.profiles p on p.id = v.driver_id
   where v.id = p_vehicle_id
     and v.driver_id = current_driver
     and p.role = 'driver'
     and v.verification_status = 'approved'
     and v.is_online = true
  on conflict (vehicle_id) do update
    set driver_id = excluded.driver_id,
        latitude = excluded.latitude,
        longitude = excluded.longitude,
        updated_at = now();

  location_saved := found;
  if location_saved and not had_fresh_location then
    perform public.dispatch_waiting_trips();
  end if;
  return location_saved;
end;
$function$;

create or replace function public.get_my_trip_offers()
returns table(
  offer_id uuid,
  trip_id uuid,
  vehicle_id uuid,
  expires_at timestamptz,
  service_type text,
  pickup_address text,
  destination_address text,
  pickup_province text,
  requested_at timestamptz
)
language plpgsql
security definer
set search_path to ''
as $function$
declare
  current_driver uuid := auth.uid();
begin
  if current_driver is null then
    raise exception 'Authentication required';
  end if;

  if not exists (
    select 1 from public.profiles p
     where p.id = current_driver and p.role = 'driver'
  ) then
    raise exception 'Driver profile required';
  end if;

  return query
    select o.id, t.id, o.vehicle_id, o.expires_at,
           t.service_type, t.pickup_address, t.destination_address,
           t.pickup_province, t.requested_at
      from public.trip_driver_offers o
      join public.trips t on t.id = o.trip_id
      join public.vehicles v on v.id = o.vehicle_id
      join public.vehicle_locations l
        on l.vehicle_id = v.id
       and l.driver_id = current_driver
     where o.driver_id = current_driver
       and o.status = 'pending'
       and o.expires_at > now()
       and t.status = 'requested'
       and t.assigned_driver_id is null
       and t.assigned_vehicle_id is null
       and v.driver_id = current_driver
       and v.verification_status = 'approved'
       and v.is_online = true
       and v.is_available = true
       and v.service_type = t.service_type
       and lower(btrim(v.service_province)) = lower(btrim(t.pickup_province))
       and l.updated_at >= now() - interval '120 seconds'
     order by o.offered_at asc;
end;
$function$;

revoke all on function public.get_my_trip_offers() from public, anon;
grant execute on function public.get_my_trip_offers() to authenticated, service_role;
