import { NextResponse } from "next/server";
import { PLATFORM_COMMISSION_BPS } from "@/lib/service-policy";

const stripeApi = "https://api.stripe.com/v1";

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

async function supabaseRequest(url: string, serviceKey: string, path: string, init: RequestInit = {}) {
  return fetch(url + path, {
    ...init,
    headers: {
      apikey: serviceKey,
      Authorization: "Bearer " + serviceKey,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
    cache: "no-store",
  });
}

export async function POST(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "");

  if (!supabaseUrl || !anonKey || !serviceKey || !stripeKey || !appUrl) {
    return jsonError("Passenger payments are not configured on the server.", 503);
  }

  const authorization = request.headers.get("authorization") || "";
  const accessToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!accessToken) return jsonError("Authentication required.", 401);

  try {
    const authResponse = await fetch(supabaseUrl + "/auth/v1/user", {
      headers: { apikey: anonKey, Authorization: "Bearer " + accessToken },
      cache: "no-store",
    });
    if (!authResponse.ok) return jsonError("Your session is invalid. Please sign in again.", 401);
    const authUser = await authResponse.json() as { id?: string };
    if (!authUser.id) return jsonError("Authentication required.", 401);

    const body = await request.json().catch(() => null) as { trip_id?: string } | null;
    const tripId = typeof body?.trip_id === "string" ? body.trip_id : "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(tripId)) {
      return jsonError("A valid trip ID is required.", 400);
    }

    const tripResponse = await supabaseRequest(
      supabaseUrl, serviceKey,
      "/rest/v1/trips?select=id,passenger_id,assigned_driver_id,status,currency,final_fare_cents,platform_fee_cents,driver_payout_cents&id=eq." + encodeURIComponent(tripId),
    );
    if (!tripResponse.ok) return jsonError("Could not verify the trip.", 502);
    const trips = await tripResponse.json() as Array<{
      id: string; passenger_id: string; assigned_driver_id: string | null; status: string;
      currency: string; final_fare_cents: number | null; platform_fee_cents: number | null; driver_payout_cents: number | null;
    }>;
    const trip = trips[0];
    if (!trip || trip.passenger_id !== authUser.id) return jsonError("Trip not found for this passenger.", 404);
    if (trip.status !== "completed") return jsonError("Payment is available after the driver completes the trip.", 409);
    if (!trip.assigned_driver_id || !trip.final_fare_cents || trip.final_fare_cents <= 0 || trip.currency !== "EUR") {
      return jsonError("The final trip fare has not been confirmed. Contact TAXIYA support.", 409);
    }

    const driverResponse = await supabaseRequest(
      supabaseUrl, serviceKey,
      "/rest/v1/profiles?select=id,role,stripe_account_id&id=eq." + encodeURIComponent(trip.assigned_driver_id),
    );
    if (!driverResponse.ok) return jsonError("Could not verify the driver's payout account.", 502);
    const drivers = await driverResponse.json() as Array<{ id: string; role: string; stripe_account_id: string | null }>;
    const driver = drivers[0];
    if (!driver || driver.role !== "driver" || !driver.stripe_account_id) {
      return jsonError("The driver has not completed secure payout setup yet.", 409);
    }

    const accountResponse = await fetch(stripeApi + "/accounts/" + encodeURIComponent(driver.stripe_account_id), {
      headers: { Authorization: "Bearer " + stripeKey },
      cache: "no-store",
    });
    const account = await accountResponse.json() as {
      payouts_enabled?: boolean; capabilities?: { transfers?: string }; error?: { message?: string };
    };
    if (!accountResponse.ok || !account.payouts_enabled || account.capabilities?.transfers !== "active") {
      return jsonError("The driver's Stripe payout account is not ready to receive this payment.", 409);
    }

    const amount = Math.round(trip.final_fare_cents);
    const fee = Math.round(amount * PLATFORM_COMMISSION_BPS / 10000);
    const payout = amount - fee;
    if (trip.platform_fee_cents !== null && trip.platform_fee_cents !== fee) {
      return jsonError("The stored platform commission does not match the fare. Contact support.", 409);
    }
    if (trip.driver_payout_cents !== null && trip.driver_payout_cents !== payout) {
      return jsonError("The stored driver payout does not match the fare. Contact support.", 409);
    }

    const paymentQuery = "/rest/v1/trip_payments?select=id,payment_status,stripe_checkout_session_id,provider_payment_id,amount_cents&trip_id=eq." + encodeURIComponent(tripId);
    const existingResponse = await supabaseRequest(supabaseUrl, serviceKey, paymentQuery);
    if (!existingResponse.ok) return jsonError("Could not check the payment record.", 502);
    const existingRows = await existingResponse.json() as Array<{
      id: string; payment_status: string; stripe_checkout_session_id: string | null;
      provider_payment_id: string | null; amount_cents: number;
    }>;
    let payment = existingRows[0];
    if (payment?.payment_status === "paid") return jsonError("This trip has already been paid.", 409);
    if (payment && payment.amount_cents !== amount) return jsonError("The payment amount has changed. Contact support.", 409);

    if (trip.platform_fee_cents === null || trip.driver_payout_cents === null) {
      const fareUpdate = await supabaseRequest(
        supabaseUrl, serviceKey, "/rest/v1/trips?id=eq." + encodeURIComponent(tripId),
        { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ platform_fee_cents: fee, driver_payout_cents: payout }) },
      );
      if (!fareUpdate.ok) return jsonError("Could not record the fare breakdown.", 502);
      const updatedFareRows = await fareUpdate.json() as Array<{ id: string; platform_fee_cents: number; driver_payout_cents: number }>;
      if (!updatedFareRows.some((row) => row.id === tripId && row.platform_fee_cents === fee && row.driver_payout_cents === payout)) {
        return jsonError("The fare breakdown changed while payment was starting. Refresh and try again.", 409);
      }
    }

    if (payment?.stripe_checkout_session_id) {
      const oldSessionResponse = await fetch(stripeApi + "/checkout/sessions/" + encodeURIComponent(payment.stripe_checkout_session_id), {
        headers: { Authorization: "Bearer " + stripeKey }, cache: "no-store",
      });
      if (!oldSessionResponse.ok) {
        // Do not replace a session we could not inspect: it may still be payable.
        return jsonError("Could not verify the previous Stripe checkout. Please retry shortly.", 502);
      }
      const oldSession = await oldSessionResponse.json() as {
        url?: string; status?: string; payment_status?: string; amount_total?: number;
        currency?: string; payment_intent?: string | { id?: string } | null;
        metadata?: Record<string, string>;
      };
      if (oldSession.status === "open" && oldSession.url) {
        return NextResponse.json({ url: oldSession.url });
      }
      // Only a confirmed expired session may be replaced. A complete or unknown
      // state must never create a second payable checkout.
      if (oldSession.status === "complete") {
        if (oldSession.payment_status === "paid") {
          const intentId = typeof oldSession.payment_intent === "string"
            ? oldSession.payment_intent
            : oldSession.payment_intent?.id;
          if (
            oldSession.amount_total !== amount ||
            oldSession.currency?.toLowerCase() !== "eur" ||
            !intentId ||
            oldSession.metadata?.trip_id !== tripId ||
            oldSession.metadata?.passenger_id !== authUser.id ||
            oldSession.metadata?.driver_id !== trip.assigned_driver_id
          ) {
            return jsonError("Stripe's completed payment does not match this trip. Contact TAXIYA support.", 409);
          }
          const reconcileResponse = await supabaseRequest(
            supabaseUrl, serviceKey,
            "/rest/v1/trip_payments?trip_id=eq." + encodeURIComponent(tripId) + "&stripe_checkout_session_id=eq." + encodeURIComponent(payment.stripe_checkout_session_id),
            { method: "PATCH", body: JSON.stringify({
              payment_status: "paid", provider_payment_id: intentId,
              paid_at: new Date().toISOString(), updated_at: new Date().toISOString(),
            }) },
          );
          if (!reconcileResponse.ok) {
            return jsonError("Stripe confirms payment, but TAXIYA could not update its payment record. Contact support; do not pay again.", 502);
          }
          return jsonError("Payment is already completed. Refresh your trips.", 409);
        }
        return jsonError("Your payment is still being processed. Refresh your trips in a moment.", 409);
      }
      if (oldSession.status !== "expired") {
        return jsonError("The previous Stripe checkout has an unknown state. Contact support before trying again.", 409);
      }
    }

    if (!payment) {
      const createPayment = await supabaseRequest(
        supabaseUrl, serviceKey, "/rest/v1/trip_payments",
        {
          method: "POST",
          headers: { Prefer: "return=representation" },
          body: JSON.stringify({
            trip_id: tripId, passenger_id: authUser.id, driver_id: trip.assigned_driver_id,
            currency: "EUR", amount_cents: amount, platform_fee_cents: fee,
            driver_payout_cents: payout, commission_bps: PLATFORM_COMMISSION_BPS, payment_status: "pending",
            payment_provider: "stripe",
          }),
        },
      );
      if (!createPayment.ok) {
        return jsonError("Could not create the payment record. Refresh and try again.", 409);
      }
      const created = await createPayment.json() as Array<{ id: string }>;
      if (!Array.isArray(created) || !created[0]?.id) {
        return jsonError("The payment record was not confirmed. Refresh and try again.", 502);
      }
      payment = { id: created[0].id, payment_status: "pending", stripe_checkout_session_id: null, provider_payment_id: null, amount_cents: amount };
    } else {
      // Detach an expired/unknown previous session atomically before creating
      // another one. This prevents its delayed webhook from marking a newer
      // checkout as paid (or a paid webhook racing this reset).
      let resetPath = "/rest/v1/trip_payments?trip_id=eq." + encodeURIComponent(tripId) + "&payment_status=in.(pending,failed)";
      if (payment.stripe_checkout_session_id) {
        resetPath += "&stripe_checkout_session_id=eq." + encodeURIComponent(payment.stripe_checkout_session_id);
      } else {
        resetPath += "&stripe_checkout_session_id=is.null";
      }
      const reset = await supabaseRequest(
        supabaseUrl, serviceKey, resetPath,
        {
          method: "PATCH",
          headers: { Prefer: "return=representation" },
          body: JSON.stringify({
            payment_status: "pending", payment_provider: "stripe",
            driver_id: trip.assigned_driver_id, stripe_checkout_session_id: null,
          }),
        },
      );
      if (!reset.ok) return jsonError("Could not prepare the payment record.", 502);
      const resetRows = await reset.json() as Array<{ id: string }>;
      if (!resetRows.length) {
        return jsonError("The payment status changed. Refresh your trips before trying again.", 409);
      }
    }

    const form = new URLSearchParams();
    form.set("mode", "payment");
    form.set("success_url", appUrl + "/trips?payment=success&session_id={CHECKOUT_SESSION_ID}");
    form.set("cancel_url", appUrl + "/trips?payment=cancelled");
    form.set("line_items[0][quantity]", "1");
    form.set("line_items[0][price_data][currency]", "eur");
    form.set("line_items[0][price_data][unit_amount]", String(amount));
    form.set("line_items[0][price_data][product_data][name]", "TAXIYA ride " + tripId.slice(0, 8));
    form.set("payment_intent_data[application_fee_amount]", String(fee));
    form.set("payment_intent_data[transfer_data][destination]", driver.stripe_account_id);
    form.set("payment_intent_data[metadata][trip_id]", tripId);
    form.set("payment_intent_data[metadata][passenger_id]", authUser.id);
    form.set("payment_intent_data[metadata][driver_id]", trip.assigned_driver_id);
    form.set("metadata[trip_id]", tripId);
    form.set("metadata[passenger_id]", authUser.id);
    form.set("metadata[driver_id]", trip.assigned_driver_id);

    // Keep retries in the same 15-minute window idempotent, but allow a
    // fresh Checkout Session after Stripe expires an older session.
    const checkoutAttemptWindow = Math.floor(Date.now() / (15 * 60 * 1000));
    const sessionResponse = await fetch(stripeApi + "/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + stripeKey,
        "Content-Type": "application/x-www-form-urlencoded",
        "Idempotency-Key": "taxiya-trip-checkout-" + tripId + "-" + (payment.stripe_checkout_session_id || "first") + "-" + checkoutAttemptWindow,
      },
      body: form,
      cache: "no-store",
    });
    const session = await sessionResponse.json() as { id?: string; url?: string; error?: { message?: string } };
    if (!sessionResponse.ok || !session.id || !session.url) {
      await supabaseRequest(
        supabaseUrl, serviceKey,
        "/rest/v1/trip_payments?trip_id=eq." + encodeURIComponent(tripId) + "&payment_status=eq.pending&stripe_checkout_session_id=is.null",
        { method: "PATCH", body: JSON.stringify({ payment_status: "failed" }) },
      );
      return jsonError(session.error?.message || "Stripe could not start the payment.", 502);
    }

    const saveSession = await supabaseRequest(
      supabaseUrl, serviceKey,
      "/rest/v1/trip_payments?trip_id=eq." + encodeURIComponent(tripId) + "&payment_status=eq.pending&stripe_checkout_session_id=is.null",
      { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ stripe_checkout_session_id: session.id, payment_provider: "stripe", payment_status: "pending" }) },
    );
    if (!saveSession.ok) return jsonError("Checkout was created but could not be linked to the trip. Contact support before paying again.", 502);
    const savedRows = await saveSession.json() as Array<{ id: string }>;
    if (!savedRows.length) {
      return jsonError("Another checkout attempt changed this payment. Refresh your trips before continuing.", 409);
    }

    return NextResponse.json({ url: session.url });
  } catch {
    return jsonError("Could not start secure passenger payment. Please try again.", 500);
  }
}
