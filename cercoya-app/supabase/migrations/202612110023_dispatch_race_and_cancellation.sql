-- TAXIYA-APP: harden concurrent dispatch and release offers on passenger cancellation.
create or replace function public.dispatch_next_trip_offer(p_trip_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $dispatch$
declare
  selected_trip public.trips%rowtype;
  candidate record;
begin
  select t.* into selected_trip
    from public.trips t
   where t.id = p_trip_id
     and t.status = 'requested'
     and t.assigned_driver_id is null
     and t.assigned_vehicle_id is null
   for update;

  if not found then
    return false;
  end if;

  update public.trip_driver_offers o
     set status = 'expired', responded_at = now()
   where o.trip_id = p_trip_id
     and o.status = 'pending'
     and o.expires_at <= now();

  if exists (
    select 1 from public.trip_driver_offers o
     where o.trip_id = p_trip_id and o.status = 'pending'
       and o.expires_at > now()
  ) then
    return false;
  end if;

  select v.id as vehicle_id, v.driver_id,
         6371000 * 2 * asin(sqrt(
           power(sin(radians((l.latitude - selected_trip.pickup_latitude) / 2)), 2)
           + cos(radians(selected_trip.pickup_latitude)) * cos(radians(l.latitude))
           * power(sin(radians((l.longitude - selected_trip.pickup_longitude) / 2)), 2)
         )) as distance_meters
    into candidate
    from public.vehicles v
    join public.profiles p on p.id = v.driver_id
    join public.vehicle_locations l
      on l.vehicle_id = v.id and l.driver_id = v.driver_id
   where v.verification_status = 'approved'
     and v.is_online = true
     and v.is_available = true
     and v.service_type = selected_trip.service_type
     and lower(btrim(v.service_province)) = lower(btrim(selected_trip.pickup_province))
     and p.role = 'driver'
     and l.updated_at >= now() - interval '120 seconds'
     and selected_trip.pickup_latitude is not null
     and selected_trip.pickup_longitude is not null
     and selected_trip.pickup_province is not null
     and not exists (
       select 1 from public.trips active
        where active.assigned_driver_id = v.driver_id
          and active.status in ('accepted','driver_arriving','in_progress')
     )
     and not exists (
       select 1 from public.trip_driver_offers prior
        where prior.trip_id = p_trip_id and prior.driver_id = v.driver_id
     )
     and not exists (
       select 1 from public.trip_driver_offers other_pending
        where other_pending.driver_id = v.driver_id
          and other_pending.status = 'pending'
          and other_pending.expires_at > now()
     )
   order by distance_meters asc, v.driver_id, v.id
   limit 1;

  if not found then
    return false;
  end if;
  if candidate.distance_meters > 25000 then
    return false;
  end if;

  -- A previous offer to this driver may have timed out on another request.
  -- Expire it before the per-driver unique pending constraint is exercised.
  update public.trip_driver_offers
     set status = 'expired', responded_at = now()
   where driver_id = candidate.driver_id
     and status = 'pending'
     and expires_at <= now();

  insert into public.trip_driver_offers
    (trip_id, driver_id, vehicle_id, status, offered_at, expires_at)
  values
    (p_trip_id, candidate.driver_id, candidate.vehicle_id,
     'pending', now(), now() + interval '2 minutes');

  return true;
exception
  when unique_violation then
    -- Another request may win this driver's pending-offer slot concurrently.
    -- Keep this passenger request waiting; the next poll dispatches its next candidate.
    return false;
end;
$dispatch$;

create or replace function public.close_trip_offers_after_passenger_cancel()
returns trigger
language plpgsql
security definer
set search_path = ''
as $cancel$
begin
  if old.status = 'requested' and new.status = 'cancelled' then
    update public.trip_driver_offers
       set status = 'superseded', responded_at = now()
     where trip_id = new.id and status = 'pending';
  end if;
  return new;
end;
$cancel$;

revoke all on function public.close_trip_offers_after_passenger_cancel() from public, anon, authenticated;

drop trigger if exists close_trip_offers_after_passenger_cancel on public.trips;
create trigger close_trip_offers_after_passenger_cancel
after update of status on public.trips
for each row
when (old.status = 'requested' and new.status = 'cancelled')
execute function public.close_trip_offers_after_passenger_cancel();
