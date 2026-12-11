-- TAXIYA.ES: securely expose compatible waiting requests to approved drivers.
-- The trips table intentionally hides unassigned requests under RLS. This RPC
-- returns only the fields needed by the driver's request list, and only when
-- the caller has an approved, online, available vehicle of that service type.

create or replace function public.list_open_trip_requests()
returns table (
  id uuid,
  service_type text,
  pickup_address text,
  destination_address text,
  requested_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not exists (
    select 1
      from public.profiles p
     where p.id = auth.uid()
       and p.role = 'driver'
  ) then
    raise exception 'Driver profile required';
  end if;

  return query
  select t.id, t.service_type, t.pickup_address, t.destination_address, t.requested_at
    from public.trips t
   where t.status = 'requested'
     and t.assigned_driver_id is null
     and t.assigned_vehicle_id is null
     and exists (
       select 1
         from public.vehicles v
        where v.driver_id = auth.uid()
          and v.service_type = t.service_type
          and v.verification_status = 'approved'
          and v.is_online = true
          and v.is_available = true
     )
     and not exists (
       select 1
         from public.trips active_trip
        where active_trip.assigned_driver_id = auth.uid()
          and active_trip.status in ('accepted', 'driver_arriving', 'in_progress')
     )
   order by t.requested_at asc, t.created_at asc
   limit 30;
end;
$$;

revoke all on function public.list_open_trip_requests() from public, anon;
grant execute on function public.list_open_trip_requests() to authenticated;

comment on function public.list_open_trip_requests() is
  'Returns a limited list of unassigned requests compatible with the authenticated approved online driver vehicles; bypasses trip RLS only inside this guarded function.';
