import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";


function verifyStripeSignature(payload: string, header: string, secret: string) {
  const parts = header.split(",").map((part) => part.trim().split("="));
  const timestamp = parts.find(([key]) => key === "t")?.[1];
  const signatures = parts.filter(([key]) => key === "v1").map(([, value]) => value);
  if (!timestamp || signatures.length === 0 || !/^\d+$/.test(timestamp)) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const expected = createHmac("sha256", secret).update(timestamp + "." + payload, "utf8").digest();
  return signatures.some((signature) => {
    if (!/^[a-f0-9]{64}$/i.test(signature)) return false;
    const supplied = Buffer.from(signature, "hex");
    return supplied.length === expected.length && timingSafeEqual(supplied, expected);
  });
}

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!secret || !supabaseUrl || !serviceKey || !stripeKey) {
    return NextResponse.json({ error: "Stripe webhook is not configured." }, { status: 503 });
  }

  const headers = {
    apikey: serviceKey,
    Authorization: "Bearer " + serviceKey,
    "Content-Type": "application/json",
  };

  const rawBody = await request.text();
  if (!rawBody || rawBody.length > 1_000_000) {
    return NextResponse.json({ error: "Stripe webhook payload is too large or empty." }, { status: 413 });
  }
  const signature = request.headers.get("stripe-signature") || "";
  if (!verifyStripeSignature(rawBody, signature, secret)) {
    return NextResponse.json({ error: "Invalid Stripe signature." }, { status: 400 });
  }

  try {
    const event = JSON.parse(rawBody) as {
      type?: string;
      data?: { object?: {
        id?: string;
        object?: string;
        payment_status?: string;
        payment_intent?: string | { id?: string } | null;
        setup_intent?: string | { id?: string } | null;
        customer?: string | { id?: string } | null;
        mode?: string;
        amount_total?: number;
        currency?: string;
        amount?: number;
        amount_refunded?: number;
        refunded?: boolean;
        metadata?: { trip_id?: string; passenger_id?: string; driver_id?: string };
      } };
    };
    const session = event.data?.object;

    if (event.type === "checkout.session.completed" && session?.object === "checkout.session" && session.mode === "setup") {
      const setupIntentId = typeof session.setup_intent === "string" ? session.setup_intent : session.setup_intent?.id;
      const customerId = typeof session.customer === "string" ? session.customer : session.customer?.id;
      if (!setupIntentId || !customerId) return NextResponse.json({ error: "Missing setup checkout details." }, { status: 400 });
      const setupResponse = await fetch("https://api.stripe.com/v1/setup_intents/" + encodeURIComponent(setupIntentId), {
        headers: { Authorization: "Bearer " + stripeKey }, cache: "no-store",
      });
      if (!setupResponse.ok) return NextResponse.json({ error: "Could not verify card setup." }, { status: 502 });
      const setup = await setupResponse.json() as { status?: string; customer?: string; payment_method?: string; metadata?: { taxiya_passenger_id?: string } };
      const passengerId = setup.metadata?.taxiya_passenger_id;
      if (setup.status !== "succeeded" || setup.customer !== customerId || !setup.payment_method || !passengerId) {
        return NextResponse.json({ error: "Card setup verification failed." }, { status: 409 });
      }
      const saved = await fetch(
        supabaseUrl + "/rest/v1/profiles?id=eq." + encodeURIComponent(passengerId) + "&stripe_customer_id=eq." + encodeURIComponent(customerId),
        {
          method: "PATCH",
          headers: { ...headers, Prefer: "return=representation" },
          body: JSON.stringify({ stripe_default_payment_method_id: setup.payment_method, stripe_card_setup_at: new Date().toISOString(), updated_at: new Date().toISOString() }),
          cache: "no-store",
        },
      );
      if (!saved.ok) return NextResponse.json({ error: "Could not save passenger payment method." }, { status: 502 });
      const rows = await saved.json() as Array<{ id: string }>;
      if (!rows.length) return NextResponse.json({ error: "Passenger customer does not match setup intent." }, { status: 409 });
      return NextResponse.json({ received: true });
    }

    if (event.type === "setup_intent.succeeded" && session?.object === "setup_intent") {
      const setup = session as typeof session & { customer?: string; payment_method?: string; metadata?: { taxiya_passenger_id?: string } };
      const passengerId = setup.metadata?.taxiya_passenger_id;
      if (!passengerId || !setup.customer || !setup.payment_method) return NextResponse.json({ error: "Missing passenger setup metadata." }, { status: 400 });
      const saved = await fetch(
        supabaseUrl + "/rest/v1/profiles?id=eq." + encodeURIComponent(passengerId) + "&stripe_customer_id=eq." + encodeURIComponent(setup.customer),
        {
          method: "PATCH",
          headers: { ...headers, Prefer: "return=representation" },
          body: JSON.stringify({ stripe_default_payment_method_id: setup.payment_method, stripe_card_setup_at: new Date().toISOString(), updated_at: new Date().toISOString() }),
          cache: "no-store",
        },
      );
      if (!saved.ok) return NextResponse.json({ error: "Could not save passenger payment method." }, { status: 502 });
      const rows = await saved.json() as Array<{ id: string }>;
      if (!rows.length) return NextResponse.json({ error: "Passenger customer does not match setup intent." }, { status: 409 });
      return NextResponse.json({ received: true });
    }

    if (event.type === "charge.refunded" && session?.object === "charge") {
      const intentId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
      const amount = session.amount;
      const refundedAmount = session.amount_refunded;
      if (!intentId || !Number.isSafeInteger(amount) || !Number.isSafeInteger(refundedAmount) ||
          amount! < 1 || refundedAmount! < 1 || refundedAmount! > amount! || session.currency?.toLowerCase() !== "eur") {
        return NextResponse.json({ error: "Stripe refund charge details are invalid." }, { status: 400 });
      }

      const paymentResponse = await fetch(
        supabaseUrl + "/rest/v1/trip_payments?select=id,amount_cents,payment_status&provider_payment_id=eq." + encodeURIComponent(intentId) + "&limit=1",
        { headers, cache: "no-store" },
      );
      if (!paymentResponse.ok) return NextResponse.json({ error: "Could not load the refunded payment record." }, { status: 502 });
      const payments = await paymentResponse.json() as Array<{ id: string; amount_cents: number; payment_status: string }>;
      const payment = payments[0];
      if (!payment) return NextResponse.json({ received: true });
      if (payment.amount_cents !== amount || !["paid", "partially_refunded", "refunded"].includes(payment.payment_status) || refundedAmount! > payment.amount_cents) {
        return NextResponse.json({ error: "Stripe refund does not match the recorded payment." }, { status: 409 });
      }

      const recorded = await fetch(supabaseUrl + "/rest/v1/rpc/record_stripe_refund", {
        method: "POST",
        headers,
        body: JSON.stringify({ p_payment_intent_id: intentId, p_amount_refunded: refundedAmount }),
        cache: "no-store",
      });
      if (!recorded.ok) return NextResponse.json({ error: "Could not record the Stripe refund." }, { status: 502 });
      return NextResponse.json({ received: true, refund_recorded: true });
    }

    if (session?.object !== "checkout.session" || !session.id) {
      return NextResponse.json({ received: true });
    }

    const isPaidEvent = event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded";
    const isFailedEvent = event.type === "checkout.session.async_payment_failed" || event.type === "checkout.session.expired";
    if (!isPaidEvent && !isFailedEvent) return NextResponse.json({ received: true });

    const tripId = session.metadata?.trip_id;
    if (!tripId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(tripId)) {
      return NextResponse.json({ error: "Missing or invalid trip metadata." }, { status: 400 });
    }

    const paymentResponse = await fetch(
      supabaseUrl + "/rest/v1/trip_payments?select=id,trip_id,passenger_id,driver_id,amount_cents,payment_status,stripe_checkout_session_id&trip_id=eq." + encodeURIComponent(tripId),
      { headers, cache: "no-store" },
    );
    if (!paymentResponse.ok) return NextResponse.json({ error: "Could not load payment record." }, { status: 502 });
    const rows = await paymentResponse.json() as Array<{
      id: string; trip_id: string; passenger_id: string; driver_id: string | null;
      amount_cents: number; payment_status: string; stripe_checkout_session_id: string | null;
    }>;
    const payment = rows[0];
    if (!payment || payment.stripe_checkout_session_id !== session.id) {
      return NextResponse.json({ error: "Checkout session does not match the payment record." }, { status: 409 });
    }
    if (session.metadata?.passenger_id !== payment.passenger_id || session.metadata?.driver_id !== payment.driver_id) {
      return NextResponse.json({ error: "Checkout metadata does not match the payment participants." }, { status: 409 });
    }

    if (isPaidEvent) {
      if (session.payment_status !== "paid") return NextResponse.json({ received: true });
      const intentId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
      if (session.amount_total !== payment.amount_cents || session.currency?.toLowerCase() !== "eur" || !intentId) {
        return NextResponse.json({ error: "Stripe payment details do not match the stored fare." }, { status: 409 });
      }
      if (payment.payment_status === "paid") return NextResponse.json({ received: true });
      const update = await fetch(
        supabaseUrl + "/rest/v1/trip_payments?trip_id=eq." + encodeURIComponent(tripId) + "&stripe_checkout_session_id=eq." + encodeURIComponent(session.id) + "&payment_status=in.(pending,failed)",
        {
          method: "PATCH",
          headers: { ...headers, Prefer: "return=representation" },
          body: JSON.stringify({ payment_status: "paid", provider_payment_id: intentId, paid_at: new Date().toISOString(), updated_at: new Date().toISOString() }),
          cache: "no-store",
        },
      );
      if (!update.ok) return NextResponse.json({ error: "Could not mark payment as paid." }, { status: 502 });
      const updatedRows = await update.json() as Array<{ id: string }>;
      if (!updatedRows.length) {
        const verify = await fetch(
          supabaseUrl + "/rest/v1/trip_payments?select=id,payment_status,stripe_checkout_session_id&trip_id=eq." + encodeURIComponent(tripId),
          { headers, cache: "no-store" },
        );
        if (!verify.ok) return NextResponse.json({ error: "Could not verify the payment status." }, { status: 502 });
        const verifiedRows = await verify.json() as Array<{ id: string; payment_status: string; stripe_checkout_session_id: string | null }>;
        if (verifiedRows[0]?.payment_status !== "paid" || verifiedRows[0]?.stripe_checkout_session_id !== session.id) {
          return NextResponse.json({ error: "Payment state changed before confirmation." }, { status: 409 });
        }
      }
    } else if (payment.payment_status !== "paid") {
      const update = await fetch(
        supabaseUrl + "/rest/v1/trip_payments?trip_id=eq." + encodeURIComponent(tripId) + "&stripe_checkout_session_id=eq." + encodeURIComponent(session.id) + "&payment_status=eq.pending",
        {
          method: "PATCH",
          headers: { ...headers, Prefer: "return=minimal" },
          body: JSON.stringify({ payment_status: "failed", updated_at: new Date().toISOString() }),
          cache: "no-store",
        },
      );
      if (!update.ok) return NextResponse.json({ error: "Could not update failed payment." }, { status: 502 });
    }

    return NextResponse.json({ received: true });
  } catch {
    return NextResponse.json({ error: "Could not process Stripe webhook event." }, { status: 500 });
  }
}
