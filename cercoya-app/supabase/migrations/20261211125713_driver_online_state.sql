-- TAXIYA-APP: keep driver online status explicit and backward-compatible.
-- Older availability workflows used is_available; the live GPS dispatcher
-- requires is_online as a separate, explicit opt-in signal.

alter table public.vehicles
  add column if not exists is_online boolean not null default false;

-- Preserve existing approved drivers who were already marked available.
update public.vehicles
   set is_online = is_available
 where is_available = true
   and is_online = false;

create index if not exists vehicles_online_dispatch_idx
  on public.vehicles (service_type, service_province, updated_at desc)
  where is_online = true
    and is_available = true
    and verification_status = 'approved';

create or replace function public.set_vehicle_availability(
  p_vehicle_id uuid,
  p_is_available boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed boolean;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  update public.vehicles v
     set is_available = p_is_available,
         is_online = p_is_available,
         updated_at = now()
   where v.id = p_vehicle_id
     and v.driver_id = auth.uid()
     and v.verification_status = 'approved'
     and (
       p_is_available = false
       or not exists (
         select 1
           from public.trips active_trip
          where active_trip.assigned_driver_id = auth.uid()
            and active_trip.status in ('accepted', 'driver_arriving', 'in_progress')
       )
     );

  changed := found;

  -- Do not dispatch inside this transaction: this UPDATE already holds the
  -- vehicle row lock, while dispatch locks trips before vehicles. Dispatch is
  -- retried by the driver's next GPS update, preserving a consistent lock order.
  return changed;
end;
$$;

revoke all on function public.set_vehicle_availability(uuid, boolean) from public, anon;
grant execute on function public.set_vehicle_availability(uuid, boolean) to authenticated;

comment on column public.vehicles.is_online is
  'Explicit driver opt-in to receive requests and publish live GPS; synchronized with is_available by set_vehicle_availability.';
