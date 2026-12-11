-- TAXIYA-APP: accept only canonical Spanish provinces for nationwide dispatch.
-- NOT VALID keeps deployment safe if older test records contain non-canonical
-- values, while PostgreSQL enforces the rule for every new or changed row.

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'vehicles_service_province_es_check'
       and conrelid = 'public.vehicles'::regclass
  ) then
    alter table public.vehicles
      add constraint vehicles_service_province_es_check
      check (
        lower(trim(service_province)) = any (array[
          'a coruña','álava','albacete','alicante','almería','asturias','ávila',
          'badajoz','barcelona','bizkaia','burgos','cáceres','cádiz','cantabria',
          'castellón','ciudad real','córdoba','cuenca','girona','granada',
          'guadalajara','gipuzkoa','huelva','huesca','illes balears','jaén',
          'la rioja','las palmas','león','lleida','lugo','madrid','málaga',
          'murcia','navarra','ourense','palencia','pontevedra','salamanca',
          'santa cruz de tenerife','segovia','sevilla','soria','tarragona',
          'teruel','toledo','valencia','valladolid','zamora','zaragoza',
          'ceuta','melilla'
        ]::text[])
      ) not valid;
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'trips_pickup_province_es_check'
       and conrelid = 'public.trips'::regclass
  ) then
    alter table public.trips
      add constraint trips_pickup_province_es_check
      check (
        pickup_province is null
        or lower(trim(pickup_province)) = any (array[
          'a coruña','álava','albacete','alicante','almería','asturias','ávila',
          'badajoz','barcelona','bizkaia','burgos','cáceres','cádiz','cantabria',
          'castellón','ciudad real','córdoba','cuenca','girona','granada',
          'guadalajara','gipuzkoa','huelva','huesca','illes balears','jaén',
          'la rioja','las palmas','león','lleida','lugo','madrid','málaga',
          'murcia','navarra','ourense','palencia','pontevedra','salamanca',
          'santa cruz de tenerife','segovia','sevilla','soria','tarragona',
          'teruel','toledo','valencia','valladolid','zamora','zaragoza',
          'ceuta','melilla'
        ]::text[])
      ) not valid;
  end if;
end;
$$;

comment on constraint vehicles_service_province_es_check on public.vehicles is
  'Restricts driver operating area to the 50 Spanish provinces plus Ceuta and Melilla.';
comment on constraint trips_pickup_province_es_check on public.trips is
  'Restricts pickup province to canonical Spanish provinces when provided.';
