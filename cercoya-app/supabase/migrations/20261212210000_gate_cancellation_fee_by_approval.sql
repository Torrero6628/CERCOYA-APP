-- Cancellation fees are disabled by default until the business owner and Spanish counsel approve them.
drop function if exists public.cancel_my_trip_request(uuid, uuid);

create function public.cancel_my_trip_request(
  p_trip_id uuid,
  p_passenger_id uuid,
  p_apply_cancellation_fee boolean
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  trip_row public.trips%rowtype;
  fee_required boolean := false;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Trusted server access required';
  end if;

  select * into trip_row
    from public.trips
   where id = p_trip_id and passenger_id = p_passenger_id
   for update;

  if not found then
    raise exception 'Trip not found for this passenger';
  end if;

  if trip_row.status = 'cancelled' then
    if not coalesce(p_apply_cancellation_fee, false)
       and trip_row.cancellation_fee_status in ('pending', 'failed') then
      update public.trips
         set cancellation_fee_cents = 0,
             cancellation_fee_status = 'none',
             stripe_cancellation_payment_intent_id = null,
             updated_at = now()
       where id = p_trip_id;
      return jsonb_build_object(
        'cancelled', true,
        'fee_required', false,
        'fee_status', 'none'
      );
    end if;

    return jsonb_build_object(
      'cancelled', true,
      'fee_required', trip_row.cancellation_fee_cents = 500,
      'fee_status', trip_row.cancellation_fee_status
    );
  end if;

  if trip_row.status = 'requested' then
    fee_required := false;
  elsif trip_row.status in ('accepted', 'driver_arriving') then
    fee_required := coalesce(p_apply_cancellation_fee, false);
  else
    raise exception 'This trip can no longer be cancelled';
  end if;

  if trip_row.assigned_vehicle_id is not null then
    update public.vehicles
       set is_available = true,
           updated_at = now()
     where id = trip_row.assigned_vehicle_id
       and driver_id = trip_row.assigned_driver_id;
  end if;

  update public.trips
     set status = 'cancelled',
         cancelled_at = now(),
         updated_at = now(),
         cancellation_fee_cents = case when fee_required then 500 else 0 end,
         cancellation_fee_status = case when fee_required then 'pending' else 'none' end
   where id = p_trip_id;

  update public.trip_driver_offers
     set status = 'superseded', responded_at = now()
   where trip_id = p_trip_id and status = 'pending';

  return jsonb_build_object(
    'cancelled', true,
    'fee_required', fee_required,
    'fee_status', case when fee_required then 'pending' else 'none' end
  );
end;
$function$;

revoke all on function public.cancel_my_trip_request(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.cancel_my_trip_request(uuid, uuid, boolean) to service_role;
