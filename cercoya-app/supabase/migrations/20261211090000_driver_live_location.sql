-- Store the driver's live position only while an assigned trip is active.
alter table public.trips
  add column if not exists driver_latitude double precision,
  add column if not exists driver_longitude double precision,
  add column if not exists driver_location_updated_at timestamptz;

create or replace function public.update_driver_trip_location(
  p_trip_id uuid,
  p_latitude double precision,
  p_longitude double precision
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null
     or p_latitude is null or p_longitude is null
     or p_latitude < -90 or p_latitude > 90
     or p_longitude < -180 or p_longitude > 180 then
    return false;
  end if;

  update public.trips
     set driver_latitude = p_latitude,
         driver_longitude = p_longitude,
         driver_location_updated_at = now()
   where id = p_trip_id
     and assigned_driver_id = auth.uid()
     and status in ('accepted', 'driver_arriving', 'in_progress');

  return found;
end;
$$;

revoke all on function public.update_driver_trip_location(uuid, double precision, double precision) from public;
grant execute on function public.update_driver_trip_location(uuid, double precision, double precision) to authenticated;
