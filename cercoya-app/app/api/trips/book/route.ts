import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { launchProvinces } from "@/lib/spanish-coverage";


type BookingInput = {
  action?: "quote" | "create" | "taxi_create";
  service_type?: string;
  pickup_address?: string;
  destination_address?: string;
  pickup_province?: string;
  pickup_latitude?: number;
  pickup_longitude?: number;
  quote_token?: string;
  request_id?: string;
};

type QuotePayload = {
  quote_id: string;
  passenger_id: string;
  service_type: "vtc";
  pickup_address: string;
  destination_address: string;
  pickup_province: string;
  pickup_latitude: number;
  pickup_longitude: number;
  destination_latitude: number;
  destination_longitude: number;
  quoted_fare_cents: number;
  distance_meters: number;
  duration_seconds: number;
  expires_at: number;
};

const provinces = new Set<string>(launchProvinces);



const fail = (message: string, status: number) =>
  NextResponse.json({ error: message }, { status });

function sign(value: string, secret: string) {
  return createHmac("sha256", secret).update(value).digest("base64url");
}

function makeToken(payload: QuotePayload, secret: string) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return encoded + "." + sign(encoded, secret);
}

function readToken(token: string, secret: string): QuotePayload | null {
  const [encoded, signature, extra] = token.split(".");
  if (!encoded || !signature || extra) return null;
  const expected = Buffer.from(sign(encoded, secret));
  const supplied = Buffer.from(signature);
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as QuotePayload;
    if (payload.service_type !== "vtc" || !payload.quote_id || !payload.passenger_id ||
        !Number.isInteger(payload.quoted_fare_cents) || payload.quoted_fare_cents < 1 ||
        payload.expires_at < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

function validCoordinates(lat: unknown, lng: unknown) {
  // Launch coverage is mainland Spain; reject coordinates outside that territory.
  return typeof lat === "number" && Number.isFinite(lat) && lat >= 35 && lat <= 44 &&
    typeof lng === "number" && Number.isFinite(lng) && lng >= -10 && lng <= 5;
}

function normalizeProvince(value: string) {
  return value.normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").trim().toLowerCase()
    .replace(/^provincia de /, "");
}

async function verifyPickupProvince(latitude: number, longitude: number, expectedProvince: string) {
  const mapsKey = process.env.GOOGLE_MAPS_SERVER_API_KEY;
  if (!mapsKey) return { ok: false, status: 503, error: "Google Geocoding is not configured for pickup verification." };
  const params = new URLSearchParams({
    latlng: latitude + "," + longitude,
    key: mapsKey,
    language: "es",
    result_type: "administrative_area_level_2",
  });
  const response = await fetch("https://maps.googleapis.com/maps/api/geocode/json?" + params.toString(), {
    cache: "no-store",
  });
  if (!response.ok) return { ok: false, status: 502, error: "Could not verify the pickup province." };
  const result = await response.json() as {
    status?: string;
    results?: Array<{ address_components?: Array<{ long_name?: string; short_name?: string; types?: string[] }> }>;
  };
  if (result.status !== "OK" || !result.results?.length) {
    return { ok: false, status: 422, error: "The pickup GPS position could not be matched to a Spanish province." };
  }
  const components = result.results.flatMap((entry) => entry.address_components || []);
  const country = components.find((component) => component.types?.includes("country"));
  const province = components.find((component) => component.types?.includes("administrative_area_level_2"));
  if (country?.short_name !== "ES" || !province ||
      normalizeProvince(province.long_name || province.short_name || "") !== normalizeProvince(expectedProvince)) {
    return { ok: false, status: 422, error: "The selected province does not match the pickup GPS position." };
  }
  return { ok: true as const };
}

type PassengerAccess =
  | { error: string; status: number }
  | { userId: string; supabaseUrl: string; serviceKey: string };

async function getPassenger(request: Request): Promise<PassengerAccess> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.replace(/^Bearer\s+/i, "");
  if (!supabaseUrl || !anonKey || !serviceKey) return { error: "Booking service is not configured.", status: 503 as const };
  if (!token || token === authorization) return { error: "Authentication required.", status: 401 as const };

  const auth = await fetch(supabaseUrl + "/auth/v1/user", {
    headers: { apikey: anonKey, Authorization: "Bearer " + token },
    cache: "no-store",
  });
  if (!auth.ok) return { error: "Your session is invalid.", status: 401 as const };
  const user = await auth.json() as { id?: string };
  if (!user.id) return { error: "Authentication required.", status: 401 as const };

  const profileResponse = await fetch(
    supabaseUrl + "/rest/v1/profiles?select=role,stripe_customer_id,stripe_default_payment_method_id&id=eq." + encodeURIComponent(user.id),
    { headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey }, cache: "no-store" },
  );
  if (!profileResponse.ok) return { error: "Passenger profile could not be verified.", status: 502 as const };
  const profiles = await profileResponse.json() as Array<{
    role?: string;
    stripe_customer_id?: string | null;
    stripe_default_payment_method_id?: string | null;
  }>;
  const profile = profiles[0];
  if (!profile || profile.role !== "passenger") return { error: "Only passenger accounts can request a ride.", status: 403 as const };
  if (!profile.stripe_customer_id || !profile.stripe_default_payment_method_id) {
    return { error: "Add and save a bank card before requesting a ride.", status: 402 as const };
  }
  return { userId: user.id, supabaseUrl, serviceKey };
}

async function insertTrip(
  supabaseUrl: string,
  serviceKey: string,
  row: Record<string, unknown>,
  idempotent = false,
) {
  const url = supabaseUrl + "/rest/v1/trips" + (idempotent ? "?on_conflict=id" : "");
  const response = await fetch(url, {
    method: "POST",
    headers: {
      apikey: serviceKey,
      Authorization: "Bearer " + serviceKey,
      "Content-Type": "application/json",
      Prefer: idempotent ? "resolution=ignore-duplicates,return=representation" : "return=representation",
    },
    body: JSON.stringify(row),
    cache: "no-store",
  });
  if (!response.ok) return null;
  const rows = await response.json() as Array<{ id?: string }>;
  if (rows[0]?.id) return rows[0];
  if (idempotent && typeof row.id === "string") {
    const existing = await fetch(
      supabaseUrl + "/rest/v1/trips?select=id&id=eq." + encodeURIComponent(row.id) + "&passenger_id=eq." + encodeURIComponent(String(row.passenger_id)),
      { headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey }, cache: "no-store" },
    );
    if (existing.ok) {
      const found = await existing.json() as Array<{ id?: string }>;
      if (found[0]?.id) return found[0];
    }
  }
  return null;
}

export async function POST(request: Request) {
  try {
    const passenger = await getPassenger(request);
    if ("error" in passenger) return fail(passenger.error, passenger.status);

    const body = await request.json() as BookingInput;
    const action = body.action;
    if (action === "taxi_create") {
      if (typeof body.request_id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.request_id) ||
          body.service_type !== "taxi" ||
          typeof body.pickup_address !== "string" || !body.pickup_address.trim() || body.pickup_address.length > 300 ||
          typeof body.destination_address !== "string" || !body.destination_address.trim() || body.destination_address.length > 300 ||
          typeof body.pickup_province !== "string" || !provinces.has(body.pickup_province) ||
          !validCoordinates(body.pickup_latitude, body.pickup_longitude)) {
        return fail("Check the pickup, destination, province and GPS position.", 400);
      }
      const provinceCheck = await verifyPickupProvince(body.pickup_latitude!, body.pickup_longitude!, body.pickup_province);
      if (!provinceCheck.ok) return fail(provinceCheck.error, provinceCheck.status);
      const trip = await insertTrip(passenger.supabaseUrl, passenger.serviceKey, {
        id: body.request_id,
        passenger_id: passenger.userId,
        service_type: "taxi",
        pickup_address: body.pickup_address.trim(),
        destination_address: body.destination_address.trim(),
        pickup_province: body.pickup_province,
        pickup_latitude: body.pickup_latitude,
        pickup_longitude: body.pickup_longitude,
      }, true);
      if (!trip?.id) return fail("Taxi request could not be created.", 502);
      return NextResponse.json({ trip_id: trip.id, created: true });
    }

    const signingSecret = process.env.TAXIYA_QUOTE_SIGNING_SECRET;
    if (!signingSecret || signingSecret.length < 32) return fail("Secure VTC quotes are not configured.", 503);

    if (action === "quote") {
      if (body.service_type !== "vtc" ||
          typeof body.pickup_address !== "string" || !body.pickup_address.trim() || body.pickup_address.length > 300 ||
          typeof body.destination_address !== "string" || !body.destination_address.trim() || body.destination_address.length > 300 ||
          typeof body.pickup_province !== "string" || !provinces.has(body.pickup_province) ||
          !validCoordinates(body.pickup_latitude, body.pickup_longitude)) {
        return fail("Check the pickup, destination, province and GPS position.", 400);
      }

      const mapsKey = process.env.GOOGLE_MAPS_SERVER_API_KEY;
      if (!mapsKey) return fail("VTC route calculation is not configured yet.", 503);

      let tariffs: Record<string, {
        base_fare_cents: number;
        per_km_cents: number;
        per_minute_cents: number;
        minimum_fare_cents: number;
      }>;
      try {
        tariffs = JSON.parse(process.env.VTC_TARIFFS_JSON || "{}");
      } catch {
        return fail("VTC tariffs are not configured correctly.", 503);
      }
      const tariff = tariffs[body.pickup_province];
      if (!tariff || ![tariff.base_fare_cents, tariff.per_km_cents, tariff.per_minute_cents, tariff.minimum_fare_cents].every(
        (value) => Number.isInteger(value) && value >= 0,
      ) || tariff.minimum_fare_cents < 1) {
        return fail("There is no approved VTC tariff configured for this province yet.", 503);
      }

      const provinceCheck = await verifyPickupProvince(body.pickup_latitude!, body.pickup_longitude!, body.pickup_province!);
      if (!provinceCheck.ok) return fail(provinceCheck.error, provinceCheck.status);

      const routeResponse = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": mapsKey,
          "X-Goog-FieldMask": "routes.distanceMeters,routes.duration,routes.legs.endLocation",
        },
        body: JSON.stringify({
          origin: { location: { latLng: { latitude: body.pickup_latitude, longitude: body.pickup_longitude } } },
          destination: { address: body.destination_address.trim() + ", España" },
          travelMode: "DRIVE",
          regionCode: "ES",
          languageCode: "es",
        }),
        cache: "no-store",
      });
      if (!routeResponse.ok) return fail("The route could not be calculated. Check the destination and try again.", 422);
      const routeData = await routeResponse.json() as {
        routes?: Array<{
          distanceMeters?: number;
          duration?: string;
          legs?: Array<{ endLocation?: { latLng?: { latitude?: number; longitude?: number } } }>;
        }>;
      };
      const route = routeData.routes?.[0];
      const distance = route?.distanceMeters;
      const durationSeconds = Number.parseFloat((route?.duration || "").replace(/s$/, ""));
      const destinationPoint = route?.legs?.[0]?.endLocation?.latLng;
      if (!Number.isFinite(distance) || !Number.isFinite(durationSeconds) || distance! < 1 ||
          !destinationPoint || !validCoordinates(destinationPoint.latitude, destinationPoint.longitude)) {
        return fail("A valid driving route was not found.", 422);
      }
      const distanceKm = distance! / 1000;
      const durationMinutes = durationSeconds / 60;
      const calculated = Math.ceil(
        tariff.base_fare_cents +
        distanceKm * tariff.per_km_cents +
        durationMinutes * tariff.per_minute_cents,
      );
      const fare = Math.max(tariff.minimum_fare_cents, calculated);
      if (!Number.isSafeInteger(fare) || fare > 10000000) return fail("The calculated fare is outside the permitted range.", 422);

      const payload: QuotePayload = {
        quote_id: randomUUID(),
        passenger_id: passenger.userId,
        service_type: "vtc",
        pickup_address: body.pickup_address.trim(),
        destination_address: body.destination_address.trim(),
        pickup_province: body.pickup_province,
        pickup_latitude: body.pickup_latitude!,
        pickup_longitude: body.pickup_longitude!,
        destination_latitude: destinationPoint.latitude!,
        destination_longitude: destinationPoint.longitude!,
        quoted_fare_cents: fare,
        distance_meters: Math.round(distance!),
        duration_seconds: Math.round(durationSeconds),
        expires_at: Math.floor(Date.now() / 1000) + 300,
      };
      return NextResponse.json({
        quote_token: makeToken(payload, signingSecret),
        amount_cents: fare,
        currency: "EUR",
        distance_meters: payload.distance_meters,
        duration_seconds: payload.duration_seconds,
        expires_in_seconds: 300,
      });
    }

    if (action === "create") {
      if (typeof body.quote_token !== "string") return fail("A valid VTC quote is required.", 400);
      const quote = readToken(body.quote_token, signingSecret);
      if (!quote || quote.passenger_id !== passenger.userId) return fail("The VTC quote is invalid or expired. Request a new quote.", 409);
      const trip = await insertTrip(passenger.supabaseUrl, passenger.serviceKey, {
        id: quote.quote_id,
        passenger_id: quote.passenger_id,
        service_type: "vtc",
        pickup_address: quote.pickup_address,
        destination_address: quote.destination_address,
        pickup_province: quote.pickup_province,
        pickup_latitude: quote.pickup_latitude,
        pickup_longitude: quote.pickup_longitude,
        destination_latitude: quote.destination_latitude,
        destination_longitude: quote.destination_longitude,
        quoted_fare_cents: quote.quoted_fare_cents,
        fare_source: "server_vtc_quote",
      }, true);
      if (!trip?.id) return fail("The VTC request could not be saved.", 502);
      return NextResponse.json({ trip_id: trip.id, created: true, amount_cents: quote.quoted_fare_cents });
    }

    return fail("Unsupported booking action.", 400);
  } catch {
    return fail("Could not process the ride request.", 500);
  }
}
