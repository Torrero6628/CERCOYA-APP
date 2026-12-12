-- Release the physical meter binding when its taxi trip stops being active.
-- Keep the binding only while the same trip remains in progress.
create or replace function public.bind_active_taximeter_trip()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if old.status = 'in_progress'
       and (new.status is distinct from 'in_progress'
            or new.assigned_vehicle_id is distinct from old.assigned_vehicle_id) then
      update public.taximeter_devices
         set active_trip_id = null,
             updated_at = now()
       where active_trip_id = old.id;
    end if;
  end if;

  if new.service_type = 'taxi'
     and new.status = 'in_progress'
     and new.assigned_vehicle_id is not null then
    update public.taximeter_devices
       set active_trip_id = new.id,
           updated_at = now()
     where vehicle_id = new.assigned_vehicle_id
       and is_active = true
       and (active_trip_id is null or active_trip_id = new.id);
  end if;

  return new;
end;
$$;

comment on function public.bind_active_taximeter_trip() is
  'Binds an active taxi trip to its registered taximeter and releases that binding when the trip ends or changes vehicle.';
