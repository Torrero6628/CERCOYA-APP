-- TAXIYA.ES secure driver availability controls.
-- Apply after the initial schema migration.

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

  update public.vehicles
     set is_available = p_is_available,
         updated_at = now()
   where id = p_vehicle_id
     and driver_id = auth.uid()
     and verification_status = 'approved';

  changed := found;
  return changed;
end;
$$;

revoke all on function public.set_vehicle_availability(uuid, boolean) from public;
grant execute on function public.set_vehicle_availability(uuid, boolean) to authenticated;

-- Driver registrations must include the relevant taxi/VTC permit reference.
create or replace function public.handle_new_taxiya_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  user_role text;
  vehicle_service text;
  vehicle_make text;
  vehicle_model text;
  vehicle_plate text;
  vehicle_permit text;
begin
  user_role := case
    when new.raw_user_meta_data ->> 'role' = 'driver' then 'driver'
    else 'passenger'
  end;

  insert into public.profiles (id, role, full_name, phone, city)
  values (
    new.id,
    user_role,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), 'Usuario'),
    nullif(trim(new.raw_user_meta_data ->> 'phone'), ''),
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'city'), ''), 'España')
  )
  on conflict (id) do nothing;

  if user_role = 'driver' then
    vehicle_service := new.raw_user_meta_data ->> 'service_type';
    vehicle_make := nullif(trim(new.raw_user_meta_data ->> 'vehicle_make'), '');
    vehicle_model := nullif(trim(new.raw_user_meta_data ->> 'vehicle_model'), '');
    vehicle_plate := nullif(upper(trim(new.raw_user_meta_data ->> 'plate_number')), '');
    vehicle_permit := nullif(trim(new.raw_user_meta_data ->> 'permit_reference'), '');

    if vehicle_service not in ('taxi', 'vtc')
       or vehicle_make is null
       or vehicle_model is null
       or vehicle_plate is null
       or vehicle_permit is null then
      raise exception 'Driver registration requires service type, vehicle details and permit reference';
    end if;

    insert into public.vehicles (
      driver_id, service_type, make, model, plate_number,
      permit_reference, verification_status, is_available
    )
    values (
      new.id, vehicle_service, vehicle_make, vehicle_model, vehicle_plate,
      vehicle_permit, 'pending', false
    );
  end if;

  return new;
end;
$$;
