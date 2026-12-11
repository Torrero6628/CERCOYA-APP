import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

type MeterEvent = {
  provider: "spartan_titan" | "taxitronic" | "hale" | "other";
  event_id: string;
  trip_id: string;
  state: "stopped";
  fare_cents: number;
  currency: "EUR";
  tariff_id?: string;
  distance_meters?: number;
  started_at?: string;
  ended_at: string;
};

type Device = {
  provider: MeterEvent["provider"];
  webhook_secret: string;
};

const fail = (message: string, status: number) =>
  NextResponse.json({ error: message }, { status });

function isUuid(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function validIsoDate(value: unknown): value is string {
  return typeof value === "string" &&
    value.length <= 40 &&
    Number.isFinite(Date.parse(value));
}

export async function POST(request: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceKey) return fail("Taximeter ingestion is not configured.", 503);

    const deviceId = request.headers.get("x-taxiya-device-id") || "";
    const timestamp = request.headers.get("x-taxiya-timestamp") || "";
    const signature = request.headers.get("x-taxiya-signature") || "";
    if (!/^[A-Za-z0-9._:-]{3,160}$/.test(deviceId) ||
        !/^\d{10}$/.test(timestamp) ||
        !/^[a-f0-9]{64}$/i.test(signature)) {
      return fail("Missing or invalid device signature headers.", 401);
    }

    const sentAt = Number(timestamp);
    if (!Number.isSafeInteger(sentAt) || Math.abs(Date.now() / 1000 - sentAt) > 300) {
      return fail("Taximeter event timestamp is outside the allowed window.", 401);
    }

    const rawBody = await request.text();
    if (!rawBody || rawBody.length > 16_384) return fail("Invalid taximeter event size.", 413);

    const devicesResponse = await fetch(
      supabaseUrl + "/rest/v1/taximeter_devices?select=provider,webhook_secret&device_id=eq." +
        encodeURIComponent(deviceId) + "&is_active=eq.true",
      {
        headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey },
        cache: "no-store",
      },
    );
    if (!devicesResponse.ok) return fail("Taximeter device registry is unavailable.", 502);
    const devices = await devicesResponse.json() as Device[];
    const device = devices[0];
    if (!device || device.webhook_secret.length < 32) return fail("Unknown or inactive taximeter device.", 401);

    const expected = createHmac("sha256", device.webhook_secret)
      .update(timestamp + "." + rawBody)
      .digest();
    const supplied = Buffer.from(signature, "hex");
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
      return fail("Taximeter signature verification failed.", 401);
    }

    let event: MeterEvent;
    try {
      event = JSON.parse(rawBody) as MeterEvent;
    } catch {
      return fail("Taximeter event is not valid JSON.", 400);
    }

    if (event.provider !== device.provider ||
        typeof event.event_id !== "string" || !/^[A-Za-z0-9._:-]{3,160}$/.test(event.event_id) ||
        !isUuid(event.trip_id) ||
        event.state !== "stopped" ||
        !Number.isSafeInteger(event.fare_cents) || event.fare_cents < 1 || event.fare_cents > 10_000_000 ||
        event.currency !== "EUR" ||
        (event.tariff_id !== undefined && (typeof event.tariff_id !== "string" || event.tariff_id.length > 80)) ||
        (event.distance_meters !== undefined && (!Number.isSafeInteger(event.distance_meters) || event.distance_meters < 0)) ||
        !validIsoDate(event.ended_at) ||
        (event.started_at !== undefined && !validIsoDate(event.started_at))) {
      return fail("Taximeter event fields are invalid or incomplete.", 400);
    }

    const endedAt = Date.parse(event.ended_at);
    if (Math.abs(Date.now() - endedAt) > 24 * 60 * 60 * 1000 ||
        (event.started_at && Date.parse(event.started_at) > endedAt)) {
      return fail("Taximeter trip timestamps are invalid.", 400);
    }

    const rpcResponse = await fetch(supabaseUrl + "/rest/v1/rpc/record_verified_taximeter_reading", {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: "Bearer " + serviceKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        p_provider: event.provider,
        p_device_id: deviceId,
        p_provider_event_id: event.event_id,
        p_trip_id: event.trip_id,
        p_fare_cents: event.fare_cents,
        p_currency: event.currency,
        p_tariff_id: event.tariff_id || null,
        p_distance_meters: event.distance_meters ?? null,
        p_meter_started_at: event.started_at || null,
        p_meter_ended_at: event.ended_at,
      }),
      cache: "no-store",
    });
    if (!rpcResponse.ok) {
      const details = await rpcResponse.text();
      if (details.includes("Unknown or inactive taximeter device")) return fail("Taximeter device is not registered.", 403);
      if (details.includes("does not match an unfinished taxi trip")) return fail("Taximeter reading does not match an active taxi trip.", 409);
      if (details.includes("already used")) return fail("Taximeter event was already used for another reading.", 409);
      return fail("Taximeter reading was rejected by the trip authority.", 409);
    }

    const result = await rpcResponse.json() as string;
    return NextResponse.json({ accepted: true, result });
  } catch {
    return fail("Could not process the signed taximeter event.", 500);
  }
}
