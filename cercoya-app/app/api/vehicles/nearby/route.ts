import { NextResponse } from "next/server";
import { launchProvinces } from "@/lib/spanish-coverage";
import { PUBLIC_MAP_SERVICE_TYPES } from "@/lib/service-policy";

const RADIUS_KM = 15;
const MAX_LOCATION_AGE_SECONDS = 120;

type User = { id: string };

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const radians = (value: number) => value * Math.PI / 180;
  const dLat = radians(lat2 - lat1);
  const dLon = radians(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export async function GET(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !anonKey || !serviceKey) return fail("Vehicle availability is not configured.", 503);

  const authorization = request.headers.get("authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) return fail("Authentication required.", 401);

  const url = new URL(request.url);
  const latitude = Number(url.searchParams.get("lat"));
  const longitude = Number(url.searchParams.get("lng"));
  const province = url.searchParams.get("province") || "";
  const serviceType = url.searchParams.get("service") || "all";
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < 35 || latitude > 44 ||
      longitude < -10 || longitude > 5 || !launchProvinces.includes(province as (typeof launchProvinces)[number]) ||
      !["all", "taxi", "vtc"].includes(serviceType)) {
    return fail("Invalid pickup location or launch province.", 400);
  }

  try {
    const userResponse = await fetch(supabaseUrl + "/auth/v1/user", {
      headers: { apikey: anonKey, Authorization: "Bearer " + token },
      cache: "no-store",
    });
    if (!userResponse.ok) return fail("Invalid session.", 401);
    const user = await userResponse.json() as User;
    if (!user.id) return fail("Invalid session.", 401);

    const profileResponse = await fetch(
      supabaseUrl + "/rest/v1/profiles?select=role&id=eq." + encodeURIComponent(user.id),
      { headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey }, cache: "no-store" },
    );
    if (!profileResponse.ok) return fail("Could not verify passenger account.", 502);
    const profiles = await profileResponse.json() as Array<{ role: string }>;
    if (profiles[0]?.role !== "passenger") return fail("Passenger account required.", 403);
    if (serviceType === "vtc") {
      return NextResponse.json({ vehicles: [], count: 0 }, { headers: { "Cache-Control": "no-store" } });
    }

    const latDelta = RADIUS_KM / 110.574;
    const lonDelta = RADIUS_KM / (111.320 * Math.max(Math.cos(latitude * Math.PI / 180), 0.2));
    const cutoff = new Date(Date.now() - MAX_LOCATION_AGE_SECONDS * 1000).toISOString();
    const locationParams = new URLSearchParams({
      select: "vehicle_id,driver_id,latitude,longitude,updated_at",
      updated_at: "gte." + cutoff,
      and: "(latitude.gte." + (latitude - latDelta) + ",latitude.lte." + (latitude + latDelta) +
        ",longitude.gte." + (longitude - lonDelta) + ",longitude.lte." + (longitude + lonDelta) + ")",
      order: "updated_at.desc",
      limit: "500",
    });
    const locationsResponse = await fetch(supabaseUrl + "/rest/v1/vehicle_locations?" + locationParams.toString(), {
      headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey },
      cache: "no-store",
    });
    if (!locationsResponse.ok) return fail("Could not load live vehicle locations.", 502);
    const locations = (await locationsResponse.json() as Array<{
      vehicle_id: string; driver_id: string; latitude: number; longitude: number; updated_at: string;
    }>).filter((location) => Date.parse(location.updated_at) >= Date.now() - 120_000);
    if (locations.length === 0) return NextResponse.json({ vehicles: [], count: 0 }, { headers: { "Cache-Control": "no-store" } });

    const ids = [...new Set(locations.map((location) => location.vehicle_id))];
    const vehicleParams = new URLSearchParams({
      select: "id,driver_id,service_type,make,model,service_province",
      id: "in.(" + ids.join(",") + ")",
      service_province: "eq." + province,
      verification_status: "eq.approved",
      is_active: "eq.true",
      is_online: "eq.true",
      is_available: "eq.true",
    });
    // Pre-booking maps must not reveal live VTC vehicle positions.
    // VTC location is exposed only after a service contract is confirmed;
    // regional rules can be stricter (notably Andalucía).
    vehicleParams.set("service_type", "in.(" + PUBLIC_MAP_SERVICE_TYPES.join(",") + ")");
    const vehiclesResponse = await fetch(supabaseUrl + "/rest/v1/vehicles?" + vehicleParams.toString(), {
      headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey },
      cache: "no-store",
    });
    if (!vehiclesResponse.ok) return fail("Could not load available vehicles.", 502);
    const vehicles = (await vehiclesResponse.json() as Array<{
      id: string; driver_id: string; service_type: "taxi" | "vtc"; make: string; model: string; service_province: string;
    }>).filter((vehicle) => PUBLIC_MAP_SERVICE_TYPES.includes(vehicle.service_type as (typeof PUBLIC_MAP_SERVICE_TYPES)[number]));
    const vehicleById = new Map(vehicles.map((vehicle) => [vehicle.id, vehicle]));
    const freshLocations = locations
      .map((location) => ({ location, vehicle: vehicleById.get(location.vehicle_id) }))
      .filter((entry): entry is { location: typeof locations[number]; vehicle: typeof vehicles[number] } => Boolean(entry.vehicle && entry.location.driver_id === entry.vehicle.driver_id))
      .map(({ location, vehicle }) => ({
        vehicle,
        distance: distanceKm(latitude, longitude, location.latitude, location.longitude),
        latitude: location.latitude,
        longitude: location.longitude,
      }))
      .filter((entry) => entry.distance <= RADIUS_KM)
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 20);

    const markers = freshLocations.map((entry, index) => ({
      marker_id: "available-" + (index + 1),
      service_type: entry.vehicle.service_type,
      make: entry.vehicle.make,
      model: entry.vehicle.model,
      distance_km: Math.round(entry.distance * 10) / 10,
      // Deliberately approximate coordinates to avoid exposing a driver's live location.
      latitude: Math.round(entry.latitude * 100) / 100,
      longitude: Math.round(entry.longitude * 100) / 100,
    }));
    return NextResponse.json({ vehicles: markers, count: markers.length }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return fail("Could not calculate nearby vehicle availability.", 500);
  }
}
