import { NextResponse } from "next/server";

const stripeApi = "https://api.stripe.com/v1";
const fail = (message: string, status: number) => NextResponse.json({ error: message }, { status });

export async function POST(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!supabaseUrl || !anonKey || !serviceKey || !stripeKey) return fail("Cancellation payments are not configured.", 503);
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.replace(/^Bearer\s+/i, "");
  if (!token || token === authorization) return fail("Authentication required.", 401);

  try {
    const auth = await fetch(supabaseUrl + "/auth/v1/user", { headers: { apikey: anonKey, Authorization: "Bearer " + token }, cache: "no-store" });
    if (!auth.ok) return fail("Your session is invalid.", 401);
    const user = await auth.json() as { id?: string };
    if (!user.id) return fail("Authentication required.", 401);

    const body = await request.json() as { trip_id?: string };
    if (!body.trip_id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.trip_id)) return fail("Invalid trip.", 400);

    const cancelled = await fetch(supabaseUrl + "/rest/v1/rpc/cancel_my_trip_request", {
      method: "POST",
      headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json" },
      body: JSON.stringify({ p_trip_id: body.trip_id, p_passenger_id: user.id, p_apply_cancellation_fee: process.env.TAXIYA_CANCELLATION_FEE_APPROVED?.trim().toLowerCase() === "true" }), cache: "no-store",
    });
    if (!cancelled.ok) {
      const error = await cancelled.json().catch(() => ({})) as { message?: string };
      return fail(error.message || "Trip could not be cancelled.", 409);
    }
    const result = await cancelled.json() as { cancelled?: boolean; fee_required?: boolean; fee_status?: string };
    if (!result.cancelled) return fail("Trip could not be cancelled.", 409);
    if (!result.fee_required || result.fee_status === "paid") return NextResponse.json({ cancelled: true, fee_charged: result.fee_status === "paid", fee_cents: result.fee_required ? 500 : 0 });

    const profilesResponse = await fetch(supabaseUrl + "/rest/v1/profiles?select=stripe_customer_id,stripe_default_payment_method_id&id=eq." + encodeURIComponent(user.id), {
      headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey }, cache: "no-store",
    });
    if (!profilesResponse.ok) return fail("Trip cancelled, but payment details could not be loaded. Contact support.", 502);
    const profiles = await profilesResponse.json() as Array<{ stripe_customer_id: string | null; stripe_default_payment_method_id: string | null }>;
    const profile = profiles[0];
    if (!profile?.stripe_customer_id || !profile.stripe_default_payment_method_id) {
      await fetch(supabaseUrl + "/rest/v1/trips?id=eq." + encodeURIComponent(body.trip_id), {
        method: "PATCH", headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json" },
        body: JSON.stringify({ cancellation_fee_status: "failed" }), cache: "no-store",
      });
      return fail("Trip cancelled. The EUR 5 cancellation fee could not be collected; please update your card.", 402);
    }

    const intentResponse = await fetch(stripeApi + "/payment_intents", {
      method: "POST",
      headers: { Authorization: "Bearer " + stripeKey, "Content-Type": "application/x-www-form-urlencoded", "Idempotency-Key": "taxiya-cancel-fee-" + body.trip_id + "-" + profile.stripe_default_payment_method_id },
      body: new URLSearchParams({
        amount: "500",
        currency: "eur",
        customer: profile.stripe_customer_id,
        payment_method: profile.stripe_default_payment_method_id,
        confirm: "true",
        off_session: "true",
        "metadata[trip_id]": body.trip_id,
        "metadata[passenger_id]": user.id,
        "metadata[fee_type]": "passenger_cancellation",
        "metadata[platform]": "TAXIYA",
      }), cache: "no-store",
    });
    const intent = await intentResponse.json() as { id?: string; status?: string; error?: { message?: string } };
    if (!intentResponse.ok || intent.status !== "succeeded" || !intent.id) {
      await fetch(supabaseUrl + "/rest/v1/trips?id=eq." + encodeURIComponent(body.trip_id) + "&cancellation_fee_status=eq.pending", {
        method: "PATCH", headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json" },
        body: JSON.stringify({ cancellation_fee_status: "failed" }), cache: "no-store",
      });
      return fail("Trip cancelled. The EUR 5 fee could not be charged. Please update your card or contact support.", 402);
    }

    const saved = await fetch(supabaseUrl + "/rest/v1/trips?id=eq." + encodeURIComponent(body.trip_id) + "&cancellation_fee_status=eq.pending", {
      method: "PATCH",
      headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json", Prefer: "return=representation" },
      body: JSON.stringify({ cancellation_fee_status: "paid", stripe_cancellation_payment_intent_id: intent.id }), cache: "no-store",
    });
    if (!saved.ok) return fail("Fee charged, but confirmation is delayed. Contact support with trip reference " + body.trip_id + ".", 502);
    return NextResponse.json({ cancelled: true, fee_charged: true, fee_cents: 500 });
  } catch {
    return fail("Could not process trip cancellation.", 500);
  }
}
