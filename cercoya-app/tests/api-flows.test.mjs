import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { POST as createTrip } from "../app/api/trips/book/route.ts";
import { POST as createCheckout } from "../app/api/stripe/checkout/route.ts";
import { POST as stripeWebhook } from "../app/api/stripe/webhook/route.ts";
import { GET as nearbyVehicles } from "../app/api/vehicles/nearby/route.ts";
import { launchCities, launchProvinces } from "../lib/spanish-coverage.ts";

const passengerId = "11111111-1111-4111-8111-111111111111";
const driverId = "22222222-2222-4222-8222-222222222222";
const tripId = "33333333-3333-4333-8333-333333333333";
const vehicleId = "44444444-4444-4444-8444-444444444444";
const sessionId = "cs_test_taxiya_123";
const originalFetch = globalThis.fetch;
const originalEnv = { ...process.env };

function configureEnv(extra = {}) {
  Object.assign(process.env, {
    NEXT_PUBLIC_SUPABASE_URL: "https://supabase.test",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon_test",
    SUPABASE_SERVICE_ROLE_KEY: "service_test",
    STRIPE_SECRET_KEY: "sk_test_taxiya",
    STRIPE_WEBHOOK_SECRET: "whsec_taxiya_test",
    NEXT_PUBLIC_APP_URL: "https://taxiya.test",
    TAXIYA_QUOTE_SIGNING_SECRET: "test-quote-signing-secret-with-at-least-32-characters",
    GOOGLE_MAPS_SERVER_API_KEY: "maps_test",
    VTC_TARIFFS_JSON: JSON.stringify({
      Madrid: { base_fare_cents: 300, per_km_cents: 120, per_minute_cents: 20, minimum_fare_cents: 500 }
    }),
    ...extra,
  });
}

function restoreEnv() {
  for (const key of Object.keys(process.env)) {
    if (!(key in originalEnv)) delete process.env[key];
  }
  Object.assign(process.env, originalEnv);
  globalThis.fetch = originalFetch;
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function request(url, body, headers = {}) {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

function authAndPassengerProfile(url) {
  if (url.endsWith("/auth/v1/user")) return json({ id: passengerId });
  if (url.includes("/rest/v1/profiles?select=role,stripe_customer_id")) {
    return json([{ role: "passenger", stripe_customer_id: "cus_test_passenger", stripe_default_payment_method_id: "pm_test_card" }]);
  }
  return null;
}

test("TAXI booking creates a passenger-owned request with a stable request ID", async () => {
  configureEnv();
  let inserted;
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    const auth = authAndPassengerProfile(url);
    if (auth) return auth;
    if (url.includes("/rest/v1/trips?on_conflict=id") && init.method === "POST") {
      inserted = JSON.parse(init.body);
      return json([{ id: inserted.id }], 201);
    }
    throw new Error("Unexpected request: " + url);
  };
  try {
    const response = await createTrip(request("https://taxiya.test/api/trips/book", {
      action: "taxi_create",
      request_id: tripId,
      service_type: "taxi",
      pickup_address: "Puerta del Sol, Madrid",
      destination_address: "Atocha, Madrid",
      pickup_province: "Madrid",
      pickup_latitude: 40.4168,
      pickup_longitude: -3.7038,
    }, { authorization: "Bearer passenger-token" }));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { trip_id: tripId, created: true });
    assert.equal(inserted.passenger_id, passengerId);
    assert.equal(inserted.service_type, "taxi");
    assert.equal(inserted.id, tripId);
  } finally {
    restoreEnv();
  }
});

test("VTC quote is server-priced and can be converted into a trip", async () => {
  configureEnv();
  let inserted;
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    const auth = authAndPassengerProfile(url);
    if (auth) return auth;
    if (url.includes("routes.googleapis.com/directions/v2:computeRoutes")) {
      return json({ routes: [{
        distanceMeters: 10000,
        duration: "1200s",
        legs: [{ endLocation: { latLng: { latitude: 40.4, longitude: -3.7 } } }],
      }] });
    }
    if (url.includes("/rest/v1/trips?on_conflict=id") && init.method === "POST") {
      inserted = JSON.parse(init.body);
      return json([{ id: inserted.id }], 201);
    }
    throw new Error("Unexpected request: " + url);
  };
  try {
    const quoteResponse = await createTrip(request("https://taxiya.test/api/trips/book", {
      action: "quote",
      service_type: "vtc",
      pickup_address: "Puerta del Sol, Madrid",
      destination_address: "Atocha, Madrid",
      pickup_province: "Madrid",
      pickup_latitude: 40.4168,
      pickup_longitude: -3.7038,
    }, { authorization: "Bearer passenger-token" }));
    assert.equal(quoteResponse.status, 200);
    const quote = await quoteResponse.json();
    assert.equal(quote.currency, "EUR");
    assert.equal(quote.amount_cents, 1900);
    assert.equal(quote.expires_in_seconds, 300);

    const createResponse = await createTrip(request("https://taxiya.test/api/trips/book", {
      action: "create",
      quote_token: quote.quote_token,
    }, { authorization: "Bearer passenger-token" }));
    assert.equal(createResponse.status, 200);
    assert.equal(inserted.service_type, "vtc");
    assert.equal(inserted.quoted_fare_cents, 1900);
    assert.equal(inserted.fare_source, "server_vtc_quote");
  } finally {
    restoreEnv();
  }
});

test("Stripe Checkout sends the 10% platform fee and 90% driver transfer", async () => {
  configureEnv();
  let checkoutForm;
  let paymentCreated = false;
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    if (url.endsWith("/auth/v1/user")) return json({ id: passengerId });
    if (url.includes("/rest/v1/trips?select=id,passenger_id")) {
      return json([{
        id: tripId, passenger_id: passengerId, assigned_driver_id: driverId,
        status: "completed", currency: "EUR", final_fare_cents: 12000,
        platform_fee_cents: 1200, driver_payout_cents: 10800,
      }]);
    }
    if (url.includes("/rest/v1/profiles?select=id,role,stripe_account_id")) {
      return json([{ id: driverId, role: "driver", stripe_account_id: "acct_test_driver" }]);
    }
    if (url.endsWith("/v1/accounts/acct_test_driver")) {
      return json({ payouts_enabled: true, capabilities: { transfers: "active" } });
    }
    if (url.includes("/rest/v1/trip_payments?select=id,payment_status")) return json([]);
    if (url.endsWith("/rest/v1/trip_payments") && init.method === "POST") {
      paymentCreated = true;
      return json([{ id: "payment_test_1" }], 201);
    }
    if (url.endsWith("/v1/checkout/sessions") && init.method === "POST") {
      checkoutForm = new URLSearchParams(init.body);
      return json({ id: sessionId, url: "https://checkout.stripe.test/session" });
    }
    if (url.includes("/rest/v1/trip_payments?trip_id=") && init.method === "PATCH") {
      return json([{ id: "payment_test_1" }]);
    }
    throw new Error("Unexpected request: " + url);
  };
  try {
    const response = await createCheckout(request("https://taxiya.test/api/stripe/checkout", {
      trip_id: tripId,
    }, { authorization: "Bearer passenger-token" }));
    assert.equal(response.status, 200);
    assert.equal((await response.json()).url, "https://checkout.stripe.test/session");
    assert.equal(paymentCreated, true);
    assert.equal(checkoutForm.get("payment_intent_data[application_fee_amount]"), "1200");
    assert.equal(checkoutForm.get("payment_intent_data[transfer_data][destination]"), "acct_test_driver");
    assert.equal(checkoutForm.get("line_items[0][price_data][unit_amount]"), "12000");
  } finally {
    restoreEnv();
  }
});

test("Stripe Checkout reuses an open session instead of creating a second charge", async () => {
  configureEnv();
  let createSessionCalls = 0;
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    if (url.endsWith("/auth/v1/user")) return json({ id: passengerId });
    if (url.includes("/rest/v1/trips?select=id,passenger_id")) {
      return json([{
        id: tripId, passenger_id: passengerId, assigned_driver_id: driverId,
        status: "completed", currency: "EUR", final_fare_cents: 12000,
        platform_fee_cents: 1200, driver_payout_cents: 10800,
      }]);
    }
    if (url.includes("/rest/v1/profiles?select=id,role,stripe_account_id")) {
      return json([{ id: driverId, role: "driver", stripe_account_id: "acct_test_driver" }]);
    }
    if (url.endsWith("/v1/accounts/acct_test_driver")) {
      return json({ payouts_enabled: true, capabilities: { transfers: "active" } });
    }
    if (url.includes("/rest/v1/trip_payments?select=id,payment_status")) {
      return json([{
        id: "payment_test_1", payment_status: "pending",
        stripe_checkout_session_id: sessionId, provider_payment_id: null, amount_cents: 12000,
      }]);
    }
    if (url.endsWith("/v1/checkout/sessions/" + sessionId)) {
      return json({ status: "open", url: "https://checkout.stripe.test/existing" });
    }
    if (url.endsWith("/v1/checkout/sessions") && init.method === "POST") {
      createSessionCalls += 1;
      return json({ id: "cs_test_second", url: "https://checkout.stripe.test/second" });
    }
    throw new Error("Unexpected request: " + url);
  };
  try {
    const response = await createCheckout(request("https://taxiya.test/api/stripe/checkout", {
      trip_id: tripId,
    }, { authorization: "Bearer passenger-token" }));
    assert.equal(response.status, 200);
    assert.equal((await response.json()).url, "https://checkout.stripe.test/existing");
    assert.equal(createSessionCalls, 0);
  } finally {
    restoreEnv();
  }
});

test("Stripe webhook verifies signatures and records a paid trip exactly once", async () => {
  configureEnv();
  let currentStatus = "pending";
  let patchCalls = 0;
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    if (url.includes("/rest/v1/trip_payments?select=id,trip_id")) {
      return json([{
        id: "payment_test_1", trip_id: tripId, passenger_id: passengerId,
        driver_id: driverId, amount_cents: 12000, payment_status: currentStatus,
        stripe_checkout_session_id: sessionId,
      }]);
    }
    if (url.includes("/rest/v1/trip_payments?trip_id=") && init.method === "PATCH") {
      patchCalls += 1;
      currentStatus = "paid";
      return json([{ id: "payment_test_1" }]);
    }
    throw new Error("Unexpected request: " + url);
  };
  try {
    const event = {
      type: "checkout.session.completed",
      data: { object: {
        id: sessionId, object: "checkout.session", payment_status: "paid",
        payment_intent: "pi_test_taxiya", amount_total: 12000, currency: "eur",
        metadata: { trip_id: tripId, passenger_id: passengerId, driver_id: driverId },
      } },
    };
    const payload = JSON.stringify(event);
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = createHmac("sha256", process.env.STRIPE_WEBHOOK_SECRET)
      .update(timestamp + "." + payload, "utf8").digest("hex");
    const headers = { "stripe-signature": "t=" + timestamp + ",v1=" + signature };

    const bad = await stripeWebhook(request("https://taxiya.test/api/stripe/webhook", event, {
      "stripe-signature": "t=" + timestamp + ",v1=" + "0".repeat(64),
    }));
    assert.equal(bad.status, 400);

    const first = await stripeWebhook(new Request("https://taxiya.test/api/stripe/webhook", {
      method: "POST", headers: { "content-type": "application/json", ...headers }, body: payload,
    }));
    assert.equal(first.status, 200);
    assert.equal(currentStatus, "paid");
    assert.equal(patchCalls, 1);

    const duplicate = await stripeWebhook(new Request("https://taxiya.test/api/stripe/webhook", {
      method: "POST", headers: { "content-type": "application/json", ...headers }, body: payload,
    }));
    assert.equal(duplicate.status, 200);
    assert.equal(patchCalls, 1);
  } finally {
    restoreEnv();
  }
});


test("Launch map has exactly the 16 approved provinces and valid Spanish city coordinates", () => {
  assert.equal(launchProvinces.length, 16);
  assert.equal(launchCities.length, 16);
  assert.deepEqual(new Set(launchCities.map((city) => city.province)), new Set(launchProvinces));
  for (const city of launchCities) {
    const [lat, lng] = city.point;
    assert.ok(lat >= 35 && lat <= 44, city.name + " latitude outside Spain");
    assert.ok(lng >= -10 && lng <= 5, city.name + " longitude outside Spain");
  }
});

test("Nearby map only returns verified Taxi vehicles and never exposes pre-booking VTC positions", async () => {
  configureEnv();
  let vehicleQuery = "";
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.endsWith("/auth/v1/user")) return json({ id: passengerId });
    if (url.includes("/rest/v1/profiles?select=role")) return json([{ role: "passenger" }]);
    if (url.includes("/rest/v1/vehicle_locations?")) {
      return json([{
        vehicle_id: vehicleId, driver_id: driverId,
        latitude: 37.3891, longitude: -5.9845, updated_at: new Date().toISOString(),
      }]);
    }
    if (url.includes("/rest/v1/vehicles?")) {
      vehicleQuery = url;
      return json([
        { id: vehicleId, driver_id: driverId, service_type: "taxi", make: "Test", model: "Taxi", service_province: "Sevilla" },
        { id: "55555555-5555-4555-8555-555555555555", driver_id: driverId, service_type: "vtc", make: "Test", model: "VTC", service_province: "Sevilla" },
      ]);
    }
    throw new Error("Unexpected request: " + url);
  };
  try {
    const response = await nearbyVehicles(new Request(
      "https://taxiya.test/api/vehicles/nearby?lat=37.3891&lng=-5.9845&province=Sevilla&service=all",
      { headers: { authorization: "Bearer passenger-token" } },
    ));
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.count, 1);
    assert.equal(result.vehicles[0].service_type, "taxi");
    assert.ok(vehicleQuery.includes("service_type=eq.taxi"));
    assert.equal(result.vehicles[0].latitude, 37.39);
    assert.equal(result.vehicles[0].longitude, -5.98);
  } finally {
    restoreEnv();
  }
});

test("Nearby map rejects unsupported provinces before querying live locations", async () => {
  configureEnv();
  let called = false;
  globalThis.fetch = async () => { called = true; throw new Error("Should not query"); };
  try {
    const response = await nearbyVehicles(new Request(
      "https://taxiya.test/api/vehicles/nearby?lat=37.3891&lng=-5.9845&province=Lisboa",
      { headers: { authorization: "Bearer passenger-token" } },
    ));
    assert.equal(response.status, 400);
    assert.equal(called, false);
  } finally {
    restoreEnv();
  }
});
