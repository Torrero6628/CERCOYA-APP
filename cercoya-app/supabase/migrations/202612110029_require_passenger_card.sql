-- Require a saved off-session card before a passenger can request a ride.
create or replace function public.require_passenger_card_for_new_trip()
returns trigger
language plpgsql
security definer
set search_path = ''
as $guard$
declare
  card_id text;
begin
  if coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;
  if coalesce(auth.role(), '') <> 'authenticated' or auth.uid() is distinct from new.passenger_id then
    raise exception 'Authenticated passenger access required';
  end if;
  select stripe_default_payment_method_id into card_id
    from public.profiles
   where id = new.passenger_id and role = 'passenger';
  if card_id is null then
    raise exception 'A payment card must be registered before requesting a ride';
  end if;
  return new;
end;
$guard$;

drop trigger if exists require_passenger_card_before_trip on public.trips;
create trigger require_passenger_card_before_trip
before insert on public.trips
for each row execute function public.require_passenger_card_for_new_trip();

revoke all on function public.require_passenger_card_for_new_trip() from public, anon, authenticated;
grant execute on function public.require_passenger_card_for_new_trip() to service_role;
