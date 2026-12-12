export const allSpanishProvinces = [
  "A Coruña", "Álava", "Albacete", "Alicante", "Almería", "Asturias", "Ávila", "Badajoz",
  "Barcelona", "Bizkaia", "Burgos", "Cáceres", "Cádiz", "Cantabria", "Castellón", "Ciudad Real",
  "Córdoba", "Cuenca", "Girona", "Granada", "Guadalajara", "Gipuzkoa", "Huelva", "Huesca",
  "Illes Balears", "Jaén", "La Rioja", "Las Palmas", "León", "Lleida", "Lugo", "Madrid",
  "Málaga", "Murcia", "Navarra", "Ourense", "Palencia", "Pontevedra", "Salamanca",
  "Santa Cruz de Tenerife", "Segovia", "Sevilla", "Soria", "Tarragona", "Teruel", "Toledo",
  "Valencia", "Valladolid", "Zamora", "Zaragoza", "Ceuta", "Melilla",
] as const;

export const launchProvinces = [
  "Madrid",
  "Barcelona", "Girona", "Lleida", "Tarragona",
  "Alicante", "Castellón", "Valencia",
  "Almería", "Cádiz", "Córdoba", "Granada", "Huelva", "Jaén", "Málaga", "Sevilla",
] as const;

export const launchCities: Array<{ name: string; province: string; point: [number, number] }> = [
  { name: "Madrid · Comunidad de Madrid", province: "Madrid", point: [40.4168, -3.7038] },
  { name: "Barcelona · Cataluña", province: "Barcelona", point: [41.3874, 2.1686] },
  { name: "Girona · Cataluña", province: "Girona", point: [41.9794, 2.8214] },
  { name: "Lleida · Cataluña", province: "Lleida", point: [41.6176, 0.6200] },
  { name: "Tarragona · Cataluña", province: "Tarragona", point: [41.1189, 1.2445] },
  { name: "Valencia · Comunidad Valenciana", province: "Valencia", point: [39.4699, -0.3763] },
  { name: "Alicante · Comunidad Valenciana", province: "Alicante", point: [38.3452, -0.4810] },
  { name: "Castellón · Comunidad Valenciana", province: "Castellón", point: [39.9864, -0.0513] },
  { name: "Málaga · Andalucía", province: "Málaga", point: [36.7213, -4.4214] },
  { name: "Sevilla · Andalucía", province: "Sevilla", point: [37.3891, -5.9845] },
  { name: "Granada · Andalucía", province: "Granada", point: [37.1773, -3.5986] },
  { name: "Córdoba · Andalucía", province: "Córdoba", point: [37.8882, -4.7794] },
  { name: "Cádiz · Andalucía", province: "Cádiz", point: [36.5271, -6.2886] },
  { name: "Almería · Andalucía", province: "Almería", point: [36.8340, -2.4637] },
  { name: "Huelva · Andalucía", province: "Huelva", point: [37.2614, -6.9447] },
  { name: "Jaén · Andalucía", province: "Jaén", point: [37.7796, -3.7849] },
];

if (launchProvinces.length !== launchCities.length ||
    launchProvinces.some((province) => !launchCities.some((city) => city.province === province))) {
  throw new Error("TAXIYA launch coverage list and map markers do not match.");
}
