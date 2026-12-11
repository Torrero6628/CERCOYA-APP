-- TAXIYA-APP: sequential, passenger-first driver offers.
-- One driver receives one offer at a time. Declines advance immediately;
-- unanswered offers expire after two minutes and are advanced by driver polling.

create table if not exists public.trip_driver_offers (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  driver_id uuid not null references public.profiles(id) on delete cascade,
  vehicle_id uuid not null references public.vehicles(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending','accepted','declined','expired','superseded')),
  offered_at timestamptz not null default now(),
  expires_at timestamptz not null,
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  unique (trip_id, driver_id),
  check (expires_at > offered_at)
);

create unique index if not exists trip_driver_offers_one_pending_per_trip
  on public.trip_driver_offers (trip_id) where status = 'pending';
create unique index if not exists trip_driver_offers_one_pending_per_driver
  on public.trip_driver_offers (driver_id) where status = 'pending';
create index if not exists trip_driver_offers_driver_pending_idx
  on public.trip_driver_offers (driver_id, expires_at) where status = 'pending';
create index if not exists trip_driver_offers_trip_history_idx
  on public.trip_driver_offers (trip_id, offered_at);

alter table public.trip_driver_offers enable row level security;
revoke all on public.trip_driver_offers from public, anon, authenticated;

drop policy if exists "Available verified drivers can view matching requests" on public.trips;

create or replace function public.dispatch_next_trip_offer(p_trip_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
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
end;
$$;

revoke all on function public.dispatch_next_trip_offer(uuid) from public, anon, authenticated;

create or replace function public.dispatch_waiting_trips()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  waiting record;
  dispatched integer := 0;
begin
  for waiting in
    select t.id
      from public.trips t
     where t.status = 'requested'
       and t.assigned_driver_id is null
       and t.assigned_vehicle_id is null
     order by t.requested_at asc, t.id
     limit 200
  loop
    if public.dispatch_next_trip_offer(waiting.id) then
      dispatched := dispatched + 1;
    end if;
  end loop;
  return dispatched;
end;
$$;

revoke all on function public.dispatch_waiting_trips() from public, anon, authenticated;

create or replace function public.start_trip_offer_dispatch()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.dispatch_next_trip_offer(new.id);
  return new;
end;
$$;

revoke all on function public.start_trip_offer_dispatch() from public, anon, authenticated;

drop trigger if exists dispatch_new_trip_request on public.trips;
create trigger dispatch_new_trip_request
after insert on public.trips
for each row
when (new.status = 'requested')
execute function public.start_trip_offer_dispatch();

create or replace function public.get_my_trip_offers()
returns table (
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
set search_path = ''
as $$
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

  perform public.dispatch_waiting_trips();

  return query
    select o.id, t.id, o.vehicle_id, o.expires_at,
           t.service_type, t.pickup_address, t.destination_address,
           t.pickup_province, t.requested_at
      from public.trip_driver_offers o
      join public.trips t on t.id = o.trip_id
     where o.driver_id = current_driver
       and o.status = 'pending'
       and o.expires_at > now()
       and t.status = 'requested'
       and t.assigned_driver_id is null
       and t.assigned_vehicle_id is null
     order by o.offered_at asc;
end;
$$;

revoke all on function public.get_my_trip_offers() from public, anon;
grant execute on function public.get_my_trip_offers() to authenticated;

create or replace function public.decline_trip_offer(p_offer_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_driver uuid := auth.uid();
  selected_trip_id uuid;
begin
  if current_driver is null then
    raise exception 'Authentication required';
  end if;

  select o.trip_id into selected_trip_id
    from public.trip_driver_offers o
   where o.id = p_offer_id and o.driver_id = current_driver;

  if not found then
    return false;
  end if;

  perform 1 from public.trips t
   where t.id = selected_trip_id
     and t.status = 'requested'
     and t.assigned_driver_id is null
     and t.assigned_vehicle_id is null
   for update;

  if not found then
    return false;
  end if;

  perform 1 from public.trip_driver_offers o
   where o.id = p_offer_id and o.driver_id = current_driver
   for update;
  if not found then
    return false;
  end if;

  update public.trip_driver_offers
     set status = 'declined', responded_at = now()
   where id = p_offer_id
     and driver_id = current_driver
     and status = 'pending'
     and expires_at > now();

  if not found then
    perform public.dispatch_next_trip_offer(selected_trip_id);
    return false;
  end if;

  perform public.dispatch_next_trip_offer(selected_trip_id);
  return true;
end;
$$;

revoke all on function public.decline_trip_offer(uuid) from public, anon;
grant execute on function public.decline_trip_offer(uuid) to authenticated;

create or replace function public.accept_trip_request(
  p_trip_id uuid,
  p_vehicle_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_driver uuid := auth.uid();
  selected_vehicle public.vehicles%rowtype;
  selected_trip public.trips%rowtype;
  selected_offer public.trip_driver_offers%rowtype;
  vehicle_latitude double precision;
  vehicle_longitude double precision;
  distance_meters double precision;
begin
  if current_driver is null then
    raise exception 'Authentication required';
  end if;

  select t.* into selected_trip
    from public.trips t
   where t.id = p_trip_id
     and t.status = 'requested'
     and t.assigned_driver_id is null
     and t.assigned_vehicle_id is null
   for update;

  if not found then
    raise exception 'Trip request is no longer available';
  end if;

  select o.* into selected_offer
    from public.trip_driver_offers o
   where o.trip_id = p_trip_id
     and o.driver_id = current_driver
     and o.vehicle_id = p_vehicle_id
     and o.status = 'pending'
     and o.expires_at > now()
   for update;

  if not found then
    perform public.dispatch_next_trip_offer(p_trip_id);
    return false;
  end if;

  perform 1
    from public.profiles p
   where p.id = current_driver and p.role = 'driver'
   for update;
  if not found then
    raise exception 'Driver profile required';
  end if;

  if exists (
    select 1 from public.trips active
     where active.assigned_driver_id = current_driver
       and active.status in ('accepted','driver_arriving','in_progress')
  ) then
    raise exception 'Driver already has an active trip';
  end if;

  select v.* into selected_vehicle
    from public.vehicles v
   where v.id = p_vehicle_id
     and v.driver_id = current_driver
     and v.verification_status = 'approved'
     and v.is_online = true
     and v.is_available = true
     and v.service_type = selected_trip.service_type
     and lower(btrim(v.service_province)) = lower(btrim(selected_trip.pickup_province))
   for update;

  if not found then
    raise exception 'Vehicle is not approved, online, available or compatible with this trip';
  end if;

  if selected_trip.pickup_latitude is null or selected_trip.pickup_longitude is null then
    raise exception 'Trip pickup GPS coordinates are required';
  end if;

  select l.latitude, l.longitude into vehicle_latitude, vehicle_longitude
    from public.vehicle_locations l
   where l.vehicle_id = selected_vehicle.id
     and l.driver_id = current_driver
     and l.updated_at >= now() - interval '120 seconds';

  if not found then
    raise exception 'A fresh driver GPS position is required to accept this trip';
  end if;

  distance_meters := 6371000 * 2 * asin(sqrt(
    power(sin(radians((vehicle_latitude - selected_trip.pickup_latitude) / 2)), 2)
    + cos(radians(selected_trip.pickup_latitude)) * cos(radians(vehicle_latitude))
    * power(sin(radians((vehicle_longitude - selected_trip.pickup_longitude) / 2)), 2)
  ));

  if distance_meters > 25000 then
    raise exception 'Pickup is outside the 25 km acceptance radius';
  end if;

  update public.trips
     set assigned_driver_id = current_driver,
         assigned_vehicle_id = selected_vehicle.id,
         status = 'accepted',
         accepted_at = now(),
         updated_at = now()
   where id = p_trip_id
     and status = 'requested'
     and assigned_driver_id is null
     and assigned_vehicle_id is null;

  if not found then
    raise exception 'Trip request was already accepted';
  end if;

  update public.vehicles
     set is_available = false, updated_at = now()
   where id = selected_vehicle.id and driver_id = current_driver;

  if not found then
    raise exception 'Vehicle availability changed; retry the request';
  end if;

  update public.trip_driver_offers
     set status = case when id = selected_offer.id then 'accepted' else 'superseded' end,
         responded_at = now()
   where trip_id = p_trip_id and status = 'pending';

  return true;
end;
$$;

revoke all on function public.accept_trip_request(uuid, uuid) from public, anon;
grant execute on function public.accept_trip_request(uuid, uuid) to authenticated;

comment on table public.trip_driver_offers is
  'Private sequential dispatch queue. One pending offer per trip; each offer expires after two minutes.';
comment on function public.get_my_trip_offers() is
  'Returns only the authenticated driver current offers and advances expired or waiting requests.';
comment on function public.decline_trip_offer(uuid) is
  'Declines the current driver offer and immediately offers the request to the next eligible driver.';
comment on function public.accept_trip_request(uuid, uuid) is
  'Accepts only the authenticated driver current, unexpired offer for the exact offered vehicle; assignment is atomic.';
