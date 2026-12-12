import { NextResponse } from "next/server";

type User = { id: string; email?: string; email_confirmed_at?: string | null; confirmed_at?: string | null };

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

async function adminConfig(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  const admins = (process.env.TAXIYA_ADMIN_EMAILS || "").split(",").map((email) => email.trim().toLowerCase()).filter(Boolean);
  if (!supabaseUrl || !anonKey || !serviceKey || !stripeKey) return { error: "Admin refund service is not configured.", status: 503 as const };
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
  return { supabaseUrl, serviceKey, stripeKey };
}

export async function GET(request: Request) {
  const cfg = await adminConfig(request);
  if ("error" in cfg && typeof cfg.error === "string") return fail(cfg.error, cfg.status ?? 500);
  try {
    const response = await fetch(
      cfg.supabaseUrl + "/rest/v1/trip_payments?select=trip_id,passenger_id,driver_id,amount_cents,currency,payment_status,paid_at,refunded_amount_cents&payment_status=eq.paid&refunded_amount_cents=eq.0&order=paid_at.desc&limit=100",
      { headers: { apikey: cfg.serviceKey, Authorization: "Bearer " + cfg.serviceKey }, cache: "no-store" },
    );
    if (!response.ok) return fail("Could not load paid trips.", 502);
    const payments = await response.json();
    return NextResponse.json({ payments }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return fail("Could not load payment records.", 500);
  }
}

export async function POST(request: Request) {
  const cfg = await adminConfig(request);
  if ("error" in cfg && typeof cfg.error === "string") return fail(cfg.error, cfg.status ?? 500);
  try {
    const body = await request.json() as { trip_id?: string; reason?: string };
    const tripId = typeof body.trip_id === "string" ? body.trip_id : "";
    const reason = body.reason || "requested_by_customer";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(tripId) ||
        !["duplicate", "fraudulent", "requested_by_customer"].includes(reason)) {
      return fail("Invalid refund request.", 400);
    }

    const paymentResponse = await fetch(
      cfg.supabaseUrl + "/rest/v1/trip_payments?select=trip_id,amount_cents,currency,payment_status,provider_payment_id,refunded_amount_cents&trip_id=eq." + encodeURIComponent(tripId) + "&limit=1",
      { headers: { apikey: cfg.serviceKey, Authorization: "Bearer " + cfg.serviceKey }, cache: "no-store" },
    );
    if (!paymentResponse.ok) return fail("Could not verify the payment.", 502);
    const payments = await paymentResponse.json() as Array<{
      trip_id: string; amount_cents: number; currency: string; payment_status: string;
      provider_payment_id: string | null; refunded_amount_cents: number;
    }>;
    const payment = payments[0];
    if (!payment || payment.payment_status !== "paid" || payment.refunded_amount_cents > 0 ||
        !payment.provider_payment_id || payment.currency !== "EUR") {
      return fail("Only an unpaid-refund, fully paid EUR trip can be refunded through this panel.", 409);
    }

    const params = new URLSearchParams({
      payment_intent: payment.provider_payment_id,
      reverse_transfer: "true",
      refund_application_fee: "true",
      reason,
      "metadata[trip_id]": tripId,
      "metadata[platform]": "TAXIYA",
    });
    const stripeResponse = await fetch("https://api.stripe.com/v1/refunds", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + cfg.stripeKey,
        "Content-Type": "application/x-www-form-urlencoded",
        "Idempotency-Key": "taxiya-full-refund-" + tripId,
      },
      body: params.toString(),
      cache: "no-store",
    });
    const refund = await stripeResponse.json() as { id?: string; status?: string; amount?: number; currency?: string; error?: { message?: string } };
    if (!stripeResponse.ok || !refund.id) return fail(refund.error?.message || "Stripe could not create the refund.", 502);

    if (refund.status === "succeeded" && typeof refund.amount === "number") {
      const recorded = await fetch(cfg.supabaseUrl + "/rest/v1/rpc/record_stripe_refund", {
        method: "POST",
        headers: { apikey: cfg.serviceKey, Authorization: "Bearer " + cfg.serviceKey, "Content-Type": "application/json" },
        body: JSON.stringify({ p_payment_intent_id: payment.provider_payment_id, p_amount_refunded: refund.amount }),
        cache: "no-store",
      });
      if (!recorded.ok) return fail("Stripe refunded the payment, but TAXIYA could not update its ledger. The signed webhook will retry the reconciliation.", 502);
    }

    return NextResponse.json({
      refunded: refund.status === "succeeded",
      refund_id: refund.id,
      status: refund.status || "unknown",
      amount_cents: refund.amount || 0,
      note: "The customer refund, destination transfer reversal and application-fee refund were requested together.",
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return fail("Could not process the refund.", 500);
  }
}
