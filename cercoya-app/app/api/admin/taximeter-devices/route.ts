import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";

type User = { id: string; email?: string; email_confirmed_at?: string | null; confirmed_at?: string | null };
const PROVIDERS = new Set(["spartan_titan", "taxitronic", "hale", "other"]);

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

async function adminConfig(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const admins = (process.env.TAXIYA_ADMIN_EMAILS || "").split(",").map((email) => email.trim().toLowerCase()).filter(Boolean);
  if (!supabaseUrl || !anonKey || !serviceKey) return { error: "Admin service is not configured.", status: 503 as const };
  if (admins.length === 0) return { error: "Set TAXIYA_ADMIN_EMAILS in the server environment.", status: 503 as const };
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) return { error: "Authentication required.", status: 401 as const };
  const response = await fetch(supabaseUrl + "/auth/v1/user", {
    headers: { apikey: anonKey, Authorization: "Bearer " + token },
    cache: "no-store",
  });
  if (!response.ok) return { error: "Invalid session.", status: 401 as const };
  const user = await response.json() as User;
  const email = user.email?.trim().toLowerCase();
  if (!user.id || !email || !(user.email_confirmed_at || user.confirmed_at) || !admins.includes(email)) {
    return { error: "Administrator access required.", status: 403 as const };
  }
  return { supabaseUrl, serviceKey };
}

export async function GET(request: Request) {
  const cfg = await adminConfig(request);
  if ("error" in cfg && typeof cfg.error === "string") return fail(cfg.error, cfg.status ?? 500);
  try {
    const [vehiclesResponse, devicesResponse] = await Promise.all([
      fetch(cfg.supabaseUrl + "/rest/v1/vehicles?select=id,service_type,make,model,plate_number,service_province,verification_status&service_type=eq.taxi&verification_status=eq.approved&order=created_at.desc", {
        headers: { apikey: cfg.serviceKey, Authorization: "Bearer " + cfg.serviceKey }, cache: "no-store",
      }),
      fetch(cfg.supabaseUrl + "/rest/v1/taximeter_devices?select=id,vehicle_id,provider,device_id,is_active,active_trip_id,created_at&order=created_at.desc", {
        headers: { apikey: cfg.serviceKey, Authorization: "Bearer " + cfg.serviceKey }, cache: "no-store",
      }),
    ]);
    if (!vehiclesResponse.ok || !devicesResponse.ok) return fail("Could not load approved taxis and taximeter devices.", 502);
    const [vehicles, devices] = await Promise.all([vehiclesResponse.json(), devicesResponse.json()]);
    return NextResponse.json({ vehicles, devices }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return fail("Could not load taximeter devices.", 500);
  }
}

export async function POST(request: Request) {
  const cfg = await adminConfig(request);
  if ("error" in cfg && typeof cfg.error === "string") return fail(cfg.error, cfg.status ?? 500);
  try {
    const body = await request.json() as {
      action?: string;
      vehicle_id?: string;
      provider?: string;
      device_id?: string;
    };

    if (body.action === "disable") {
      if (!body.device_id || !/^[0-9a-f-]{36}$/i.test(body.device_id)) return fail("Invalid taximeter device.", 400);
      const response = await fetch(
        cfg.supabaseUrl + "/rest/v1/taximeter_devices?id=eq." + encodeURIComponent(body.device_id) + "&active_trip_id=is.null",
        {
          method: "PATCH",
          headers: { apikey: cfg.serviceKey, Authorization: "Bearer " + cfg.serviceKey, "Content-Type": "application/json", Prefer: "return=representation" },
          body: JSON.stringify({ is_active: false, updated_at: new Date().toISOString() }),
          cache: "no-store",
        },
      );
      if (!response.ok) return fail("Could not disable the device.", 502);
      const rows = await response.json() as Array<{ id: string }>;
      if (rows.length === 0) return fail("Device not found or currently assigned to an active trip.", 409);
      return NextResponse.json({ disabled: true });
    }

    if (body.action !== "register" || !body.vehicle_id || !/^[0-9a-f-]{36}$/i.test(body.vehicle_id) ||
        typeof body.provider !== "string" || !PROVIDERS.has(body.provider) ||
        typeof body.device_id !== "string" || body.device_id.trim().length < 3 || body.device_id.trim().length > 160) {
      return fail("Choose an approved Taxi vehicle, provider and valid device identifier.", 400);
    }

    const vehicleResponse = await fetch(
      cfg.supabaseUrl + "/rest/v1/vehicles?select=id,service_type,verification_status&id=eq." + encodeURIComponent(body.vehicle_id),
      { headers: { apikey: cfg.serviceKey, Authorization: "Bearer " + cfg.serviceKey }, cache: "no-store" },
    );
    if (!vehicleResponse.ok) return fail("Could not verify the vehicle.", 502);
    const vehicles = await vehicleResponse.json() as Array<{ id: string; service_type: string; verification_status: string }>;
    const vehicle = vehicles[0];
    if (!vehicle || vehicle.service_type !== "taxi" || vehicle.verification_status !== "approved") {
      return fail("A taximeter can only be registered to an approved Taxi vehicle.", 409);
    }

    const secret = randomBytes(32).toString("hex");
    const insert = await fetch(cfg.supabaseUrl + "/rest/v1/taximeter_devices", {
      method: "POST",
      headers: { apikey: cfg.serviceKey, Authorization: "Bearer " + cfg.serviceKey, "Content-Type": "application/json", Prefer: "return=representation" },
      body: JSON.stringify({
        vehicle_id: vehicle.id,
        provider: body.provider,
        device_id: body.device_id.trim(),
        webhook_secret: secret,
        is_active: true,
      }),
      cache: "no-store",
    });
    if (!insert.ok) {
      const details = await insert.json().catch(() => ({})) as { message?: string; details?: string };
      return fail(details.message || details.details || "Could not register the taximeter. Check whether its device identifier is already in use.", 409);
    }
    const rows = await insert.json() as Array<{ id: string; vehicle_id: string; provider: string; device_id: string }>;
    return NextResponse.json({
      registered: true,
      device: rows[0] || null,
      webhook_secret: secret,
      note: "Copy this secret now. It is shown only once and must be configured in the approved gateway.",
    }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch {
    return fail("Could not process taximeter registration.", 500);
  }
}
