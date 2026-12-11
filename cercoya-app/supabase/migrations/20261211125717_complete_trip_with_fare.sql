-- TAXIYA-APP: the assigned driver records the agreed final fare at trip completion.
-- Amounts are EUR cents; the platform commission is fixed at 5%.

-- The prior settlement RPC returns boolean; DROP is required before changing
-- the PostgreSQL function return type to text in this intermediate revision.
drop function if exists public.complete_driver_trip_with_fare(uuid, integer);

create function public.complete_driver_trip_with_fare(
  p_trip_id uuid,
  p_final_fare_cents integer
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  vehicle_id uuid;
  fare_fee integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if p_final_fare_cents is null or p_final_fare_cents <= 0 or p_final_fare_cents > 10000000 then
    raise exception 'Final fare must be between EUR 0.01 and EUR 100,000';
  end if;

  perform pg_advisory_xact_lock(7242026, 41004);

  select t.assigned_vehicle_id
    into vehicle_id
    from public.trips t
   where t.id = p_trip_id
     and t.assigned_driver_id = auth.uid()
     and t.status = 'in_progress'
   for update;

  if not found then
    raise exception 'Trip not found or not in progress for this driver';
  end if;

  fare_fee := round(p_final_fare_cents::numeric * 500 / 10000)::integer;

  update public.trips
     set status = 'completed',
         final_fare_cents = p_final_fare_cents,
         platform_fee_cents = fare_fee,
         driver_payout_cents = p_final_fare_cents - fare_fee,
         completed_at = now(),
         updated_at = now()
   where id = p_trip_id
     and assigned_driver_id = auth.uid()
     and status = 'in_progress';

  if not found then
    raise exception 'Trip completion conflict; refresh and try again';
  end if;

  if vehicle_id is not null then
    update public.vehicles
       set is_available = is_online,
           updated_at = now()
     where id = vehicle_id
       and driver_id = auth.uid()
       and verification_status = 'approved';
    if found then
      perform public.dispatch_waiting_trips();
    end if;
  end if;

  return 'completed';
end;
$$;

revoke all on function public.complete_driver_trip_with_fare(uuid, integer) from public, anon;
grant execute on function public.complete_driver_trip_with_fare(uuid, integer) to authenticated;

comment on function public.complete_driver_trip_with_fare(uuid, integer) is
  'Completes the assigned in-progress trip, records the final EUR fare, calculates the fixed 5% platform commission, and releases the approved vehicle atomically.';
