-- Make refund reconciliation monotonic and safe against out-of-order Stripe webhooks.
create or replace function public.record_stripe_refund(
  p_payment_intent_id text,
  p_amount_refunded integer
)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if p_payment_intent_id is null
     or length(btrim(p_payment_intent_id)) < 8
     or p_amount_refunded is null
     or p_amount_refunded < 1 then
    raise exception 'Invalid Stripe refund reference or amount';
  end if;

  update public.trip_payments
     set payment_status = 'refunded',
         refunded_amount_cents = greatest(refunded_amount_cents, p_amount_refunded),
         refunded_at = coalesce(refunded_at, now()),
         updated_at = now()
   where provider_payment_id = p_payment_intent_id
     and payment_status in ('paid', 'refunded')
     and p_amount_refunded <= amount_cents;

  return found;
end;
$function$;

revoke all on function public.record_stripe_refund(text, integer) from public, anon, authenticated;
grant execute on function public.record_stripe_refund(text, integer) to service_role;

-- Keep the legacy service-only nearest-driver helper aligned with the dispatch
-- rules: only active, online, available and province-authorized vehicles qualify.
create or replace function public.find_nearest_available_drivers(
  p_trip_id uuid,
  p_radius_meters integer default 15000,
  p_location_max_age_seconds integer default 120
)
returns table(
  driver_id uuid,
  vehicle_id uuid,
  distance_meters double precision,
  location_updated_at timestamp with time zone
)
language sql
stable
security definer
set search_path to ''
as $function$
  select
    v.driver_id,
    v.id,
    6371000 * 2 * asin(sqrt(
      power(sin(radians((l.latitude - t.pickup_latitude) / 2)), 2)
      + cos(radians(t.pickup_latitude)) * cos(radians(l.latitude))
      * power(sin(radians((l.longitude - t.pickup_longitude) / 2)), 2)
    )) as distance_meters,
    l.updated_at
  from public.trips t
  join public.vehicles v
    on v.service_type = t.service_type
   and v.verification_status = 'approved'
   and v.is_active = true
   and v.is_online = true
   and v.is_available = true
   and lower(btrim(v.service_province)) = lower(btrim(t.pickup_province))
  join public.profiles p
    on p.id = v.driver_id
   and p.role = 'driver'
  join public.vehicle_locations l
    on l.vehicle_id = v.id
   and l.driver_id = v.driver_id
  where t.id = p_trip_id
    and t.status = 'requested'
    and t.assigned_driver_id is null
    and t.pickup_latitude is not null
    and t.pickup_longitude is not null
    and t.pickup_province is not null
    and l.updated_at >= now() - make_interval(secs => greatest(p_location_max_age_seconds, 1))
    and p_radius_meters between 1 and 100000
    and 6371000 * 2 * asin(sqrt(
      power(sin(radians((l.latitude - t.pickup_latitude) / 2)), 2)
      + cos(radians(t.pickup_latitude)) * cos(radians(l.latitude))
      * power(sin(radians((l.longitude - t.pickup_longitude) / 2)), 2)
    )) <= p_radius_meters
  order by distance_meters asc, l.updated_at desc
  limit 20;
$function$;

revoke all on function public.find_nearest_available_drivers(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.find_nearest_available_drivers(uuid, integer, integer) to service_role;

-- Manual driver-entered fares are obsolete; only verified meter or signed VTC
-- quotes can complete a trip.
revoke all on function public.complete_driver_trip_with_fare(uuid, integer) from public, anon, authenticated;
grant execute on function public.complete_driver_trip_with_fare(uuid, integer) to service_role;
