import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { POST as createTrip } from "../app/api/trips/book/route.ts";
import { POST as createCheckout } from "../app/api/stripe/checkout/route.ts";
import { POST as stripeWebhook } from "../app/api/stripe/webhook/route.ts";
import { GET as nearbyVehicles } from "../app/api/vehicles/nearby/route.ts";
import { POST as uploadDriverDocument } from "../app/api/driver/documents/route.ts";
import { POST as reviewDriverVerification } from "../app/api/admin/driver-verification/route.ts";
import { GET as healthStatus } from "../app/api/health/route.ts";
import { POST as taximeterWebhook } from "../app/api/taximeter/webhook/route.ts";
import { POST as cancelTrip } from "../app/api/trips/cancel/route.ts";
import { POST as createConnectAccount } from "../app/api/stripe/connect/route.ts";
import { POST as betaAccess } from "../app/api/beta-access/route.ts";
import { proxy as closedBetaProxy } from "../proxy.ts";
import { GET as getConnectStatus } from "../app/api/stripe/connect/status/route.ts";
import { launchCities, launchProvinces } from "../lib/spanish-coverage.ts";
import { DRIVER_REQUIRED_DOCUMENTS, PLATFORM_COMMISSION_BPS, PUBLIC_MAP_SERVICE_TYPES } from "../lib/service-policy.ts";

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
    if (url.includes("maps.googleapis.com/maps/api/geocode/json")) return json({ status: "OK", results: [{ address_components: [{ long_name: "Madrid", short_name: "M", types: ["administrative_area_level_2"] }, { long_name: "España", short_name: "ES", types: ["country"] }] }] });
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
    assert.equal(response.status, 200, await response.clone().text());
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
    if (url.includes("maps.googleapis.com/maps/api/geocode/json")) return json({ status: "OK", results: [{ address_components: [{ long_name: "Madrid", short_name: "M", types: ["administrative_area_level_2"] }, { long_name: "España", short_name: "ES", types: ["country"] }] }] });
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
    assert.equal(quoteResponse.status, 200, await quoteResponse.clone().text());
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
      const paymentRecord = JSON.parse(init.body);
      assert.equal(paymentRecord.commission_bps, 1000);
      assert.equal(paymentRecord.platform_fee_cents, 1200);
      assert.equal(paymentRecord.driver_payout_cents, 10800);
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
    assert.ok(new URL(vehicleQuery).searchParams.get("service_type") === "in.(taxi)");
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


test("Driver document upload rejects a spoofed PDF before storage", async () => {
  configureEnv();
  let storageCalled = false;
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.endsWith("/auth/v1/user")) return json({ id: driverId });
    if (url.includes("/rest/v1/profiles?select=role")) return json([{ role: "driver" }]);
    if (url.includes("/rest/v1/vehicles?select=id,service_type,verification_status")) {
      return json([{ id: vehicleId, service_type: "taxi" }]);
    }
    if (url.includes("/storage/v1/object/")) storageCalled = true;
    throw new Error("Unexpected request: " + url);
  };
  try {
    const form = new FormData();
    form.set("vehicle_id", vehicleId);
    form.set("document_type", "taxi_license");
    form.set("file", new File([new Uint8Array([0x00, 0x01, 0x02])], "permit.pdf", { type: "application/pdf" }));
    const response = await uploadDriverDocument(new Request("https://taxiya.test/api/driver/documents", {
      method: "POST", headers: { authorization: "Bearer driver-token" }, body: form,
    }));
    assert.equal(response.status, 400);
    assert.equal(storageCalled, false);
  } finally {
    restoreEnv();
  }
});

test("Driver document upload disables the vehicle before writing its review record", async () => {
  configureEnv();
  const calls = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    if (url.endsWith("/auth/v1/user")) return json({ id: driverId });
    if (url.includes("/rest/v1/profiles?select=role")) return json([{ role: "driver" }]);
    if (url.includes("/rest/v1/vehicles?select=id,service_type,verification_status")) {
      return json([{ id: vehicleId, service_type: "taxi" }]);
    }
    if (url.includes("/storage/v1/object/taxiya-driver-documents/") && init.method === "POST") {
      calls.push("storage-upload");
      return json({ Key: "uploaded" }, 200);
    }
    if (url.includes("/rest/v1/vehicles?id=eq.") && init.method === "PATCH") {
      calls.push("vehicle-deactivated");
      const update = JSON.parse(init.body);
      assert.equal(update.verification_status, "pending");
      assert.equal(update.is_online, false);
      assert.equal(update.is_available, false);
      return json([{ id: vehicleId }]);
    }
    if (url.endsWith("/rest/v1/documents") && init.method === "POST") {
      calls.push("document-record");
      const record = JSON.parse(init.body);
      assert.equal(record.owner_id, driverId);
      assert.equal(record.vehicle_id, vehicleId);
      assert.equal(record.document_type, "taxi_license");
      assert.equal(record.review_status, "pending");
      return json([{ id: "66666666-6666-4666-8666-666666666666", review_status: "pending" }], 201);
    }
    throw new Error("Unexpected request: " + url);
  };
  try {
    const form = new FormData();
    form.set("vehicle_id", vehicleId);
    form.set("document_type", "taxi_license");
    form.set("file", new File(["%PDF-1.4 TAXIYA"], "permit.pdf", { type: "application/pdf" }));
    const response = await uploadDriverDocument(new Request("https://taxiya.test/api/driver/documents", {
      method: "POST", headers: { authorization: "Bearer driver-token" }, body: form,
    }));
    assert.equal(response.status, 201);
    assert.deepEqual(calls, ["storage-upload", "vehicle-deactivated", "document-record"]);
  } finally {
    restoreEnv();
  }
});

test("Vehicle verification approval is blocked without province compliance confirmation", async () => {
  configureEnv({ TAXIYA_ADMIN_EMAILS: "admin@taxiya.test" });
  let vehicleUpdated = false;
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    if (url.endsWith("/auth/v1/user")) {
      return json({ id: "77777777-7777-4777-8777-777777777777", email: "admin@taxiya.test", email_confirmed_at: new Date().toISOString() });
    }
    if (url.includes("/rest/v1/vehicles?select=id,service_type,verification_status")) {
      return json([{ id: vehicleId, service_type: "taxi", verification_status: "pending" }]);
    }
    if (url.includes("/rest/v1/vehicles?id=eq.") && init.method === "PATCH") vehicleUpdated = true;
    throw new Error("Unexpected request: " + url);
  };
  try {
    const response = await reviewDriverVerification(request("https://taxiya.test/api/admin/driver-verification", {
      action: "review_vehicle", vehicle_id: vehicleId, decision: "approved",
    }, { authorization: "Bearer admin-token" }));
    assert.equal(response.status, 409);
    assert.equal(vehicleUpdated, false);
  } finally {
    restoreEnv();
  }
});

test("Unconfirmed or non-allowlisted users cannot approve driver vehicles", async () => {
  configureEnv({ TAXIYA_ADMIN_EMAILS: "admin@taxiya.test" });
  globalThis.fetch = async (input) => {
    if (String(input).endsWith("/auth/v1/user")) {
      return json({ id: "88888888-8888-4888-8888-888888888888", email: "intruder@taxiya.test", email_confirmed_at: null });
    }
    throw new Error("Admin data must not be accessed");
  };
  try {
    const response = await reviewDriverVerification(request("https://taxiya.test/api/admin/driver-verification", {
      action: "review_vehicle", vehicle_id: vehicleId, decision: "approved",
    }, { authorization: "Bearer user-token" }));
    assert.equal(response.status, 403);
  } finally {
    restoreEnv();
  }
});


test("Selecting VTC does not query or expose pre-contract live vehicle positions", async () => {
  configureEnv();
  let locationsQueried = false;
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.endsWith("/auth/v1/user")) return json({ id: passengerId });
    if (url.includes("/rest/v1/profiles?select=role")) return json([{ role: "passenger" }]);
    if (url.includes("/rest/v1/vehicle_locations?")) locationsQueried = true;
    throw new Error("VTC map must not query vehicle locations: " + url);
  };
  try {
    const response = await nearbyVehicles(new Request(
      "https://taxiya.test/api/vehicles/nearby?lat=37.3891&lng=-5.9845&province=Sevilla&service=vtc",
      { headers: { authorization: "Bearer passenger-token" } },
    ));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { vehicles: [], count: 0 });
    assert.equal(locationsQueried, false);
  } finally {
    restoreEnv();
  }
});


test("Tampered or cross-passenger VTC quotes cannot create a trip", async () => {
  configureEnv();
  let tripCreated = false;
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    if (url.endsWith("/auth/v1/user")) return json({ id: passengerId });
    if (url.includes("/rest/v1/profiles?select=role,stripe_customer_id")) {
      return json([{ role: "passenger", stripe_customer_id: "cus_test_passenger", stripe_default_payment_method_id: "pm_test_card" }]);
    }
    if (url.includes("/rest/v1/trips?on_conflict=id") && init.method === "POST") tripCreated = true;
    throw new Error("Quote verification must stop before trip creation: " + url);
  };
  try {
    const response = await createTrip(request("https://taxiya.test/api/trips/book", {
      action: "create", quote_token: "eyJmb28iOiJiYXIifQ.invalid-signature",
    }, { authorization: "Bearer passenger-token" }));
    assert.equal(response.status, 409);
    assert.equal(tripCreated, false);
  } finally {
    restoreEnv();
  }
});

test("Taxi booking rejects coordinates outside the permitted geographic range", async () => {
  configureEnv();
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.endsWith("/auth/v1/user")) return json({ id: passengerId });
    if (url.includes("/rest/v1/profiles?select=role,stripe_customer_id")) {
      return json([{ role: "passenger", stripe_customer_id: "cus_test_passenger", stripe_default_payment_method_id: "pm_test_card" }]);
    }
    throw new Error("Invalid GPS coordinates must be rejected before writes");
  };
  try {
    const response = await createTrip(request("https://taxiya.test/api/trips/book", {
      action: "taxi_create", request_id: tripId, service_type: "taxi",
      pickup_address: "Sevilla", destination_address: "Madrid",
      pickup_province: "Sevilla", pickup_latitude: 95, pickup_longitude: -5,
    }, { authorization: "Bearer passenger-token" }));
    assert.equal(response.status, 400);
  } finally {
    restoreEnv();
  }
});


test("GPS province verification blocks a booking when the selected province is false", async () => {
  configureEnv();
  let tripCreated = false;
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    if (url.endsWith("/auth/v1/user")) return json({ id: passengerId });
    if (url.includes("/rest/v1/profiles?select=role,stripe_customer_id")) {
      return json([{ role: "passenger", stripe_customer_id: "cus_test_passenger", stripe_default_payment_method_id: "pm_test_card" }]);
    }
    if (url.includes("maps.googleapis.com/maps/api/geocode/json")) {
      return json({ status: "OK", results: [{ address_components: [
        { long_name: "Madrid", short_name: "Madrid", types: ["administrative_area_level_2"] },
        { long_name: "España", short_name: "ES", types: ["country"] },
      ] }] });
    }
    if (url.includes("/rest/v1/trips?on_conflict=id") && init.method === "POST") tripCreated = true;
    throw new Error("Province mismatch must stop trip creation: " + url);
  };
  try {
    const response = await createTrip(request("https://taxiya.test/api/trips/book", {
      action: "taxi_create", request_id: tripId, service_type: "taxi",
      pickup_address: "Sevilla", destination_address: "Madrid",
      pickup_province: "Sevilla", pickup_latitude: 40.4168, pickup_longitude: -3.7038,
    }, { authorization: "Bearer passenger-token" }));
    assert.equal(response.status, 422);
    assert.equal(tripCreated, false);
  } finally {
    restoreEnv();
  }
});


test("TAXIYA commission and vehicle compliance policy are centralized", () => {
  assert.equal(PLATFORM_COMMISSION_BPS, 1000);
  assert.deepEqual(PUBLIC_MAP_SERVICE_TYPES, ["taxi"]);
  assert.ok(DRIVER_REQUIRED_DOCUMENTS.taxi.includes("taxi_license"));
  assert.ok(!DRIVER_REQUIRED_DOCUMENTS.taxi.includes("vtc_authorization"));
  assert.ok(DRIVER_REQUIRED_DOCUMENTS.vtc.includes("vtc_authorization"));
  assert.ok(!DRIVER_REQUIRED_DOCUMENTS.vtc.includes("taxi_license"));
});


test("Health endpoint reports legal and regional launch blockers instead of claiming readiness", async () => {
  configureEnv({ TAXIYA_ADMIN_EMAILS: "" });
  globalThis.fetch = async (input) => String(input).includes("/rest/v1/profiles?select=id&limit=1") ? json([]) : Promise.reject(new Error("Unexpected health probe"));
  try {
    const response = await healthStatus();
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.status, "degraded");
    assert.equal(result.launchConfigurationComplete, false);
    assert.ok(result.launchBlockers.some((item) => item.includes("TAXIYA_LEGAL_ENTITY_NAME")));
    assert.ok(result.launchBlockers.some((item) => item.includes("TAXIYA_CANCELLATION_FEE_APPROVED")));
    assert.ok(result.launchBlockers.some((item) => item.includes("VTC_TARIFFS_JSON")));
    assert.equal(result.features.pickupProvinceVerification, true);
  } finally {
    restoreEnv();
  }
});

test("Health endpoint only clears configuration gate when all 16 VTC tariffs and legal sign-off are present", async () => {
  const tariffs = Object.fromEntries(launchProvinces.map((province) => [province, {
    base_fare_cents: 300, per_km_cents: 120, per_minute_cents: 20, minimum_fare_cents: 500,
  }]));
  configureEnv({
    TAXIYA_ADMIN_EMAILS: "admin@taxiya.test",
    TAXIYA_LEGAL_ENTITY_NAME: "TAXIYA TEST SL",
    TAXIYA_LEGAL_NIF: "B12345678",
    TAXIYA_LEGAL_ADDRESS: "Calle de prueba 1, Madrid, España",
    TAXIYA_LEGAL_EMAIL: "legal@taxiya.test",
    TAXIYA_PRIVACY_POLICY_VERSION: "1.0",
    TAXIYA_TERMS_VERSION: "1.0",
    TAXIYA_LEGAL_REVIEW_APPROVED: "true",
    TAXIYA_CANCELLATION_FEE_APPROVED: "true",
    NEXT_PUBLIC_CANCELLATION_FEE_ENABLED: "true",
    VERCEL_ENV: "preview",
    NEXT_PUBLIC_MAP_TILE_URL: "https://tiles.example.test/{z}/{x}/{y}.png",
    NEXT_PUBLIC_MAP_ATTRIBUTION: "Map provider attribution",
    VTC_TARIFFS_JSON: JSON.stringify(tariffs),
  });
  globalThis.fetch = async (input) => String(input).includes("/rest/v1/profiles?select=id&limit=1") ? json([]) : Promise.reject(new Error("Unexpected health probe"));
  try {
    const response = await healthStatus();
    const result = await response.json();
    assert.equal(result.launchConfigurationComplete, true, JSON.stringify(result.launchBlockers));
    assert.deepEqual(result.launchBlockers, []);
    assert.equal(result.configuredVtcProvinces.length, 16);
  } finally {
    restoreEnv();
  }
});


test("Stripe partial refund webhook records cumulative refund and tolerates retries", async () => {
  configureEnv();
  const recordedAmounts = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    if (url.includes("/rest/v1/trip_payments?select=id,amount_cents,payment_status&provider_payment_id=")) {
      return json([{ id: "payment_test_1", amount_cents: 12000, payment_status: "paid" }]);
    }
    if (url.includes("/rest/v1/rpc/record_stripe_refund") && init.method === "POST") {
      recordedAmounts.push(JSON.parse(init.body).p_amount_refunded);
      return json(true);
    }
    throw new Error("Unexpected request: " + url);
  };
  try {
    const event = {
      type: "charge.refunded",
      data: { object: {
        id: "ch_test_refund", object: "charge", payment_intent: "pi_test_refund",
        amount: 12000, amount_refunded: 3000, currency: "eur",
      } },
    };
    const payload = JSON.stringify(event);
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = createHmac("sha256", process.env.STRIPE_WEBHOOK_SECRET)
      .update(timestamp + "." + payload, "utf8").digest("hex");
    const makeRequest = () => new Request("https://taxiya.test/api/stripe/webhook", {
      method: "POST",
      headers: { "content-type": "application/json", "stripe-signature": "t=" + timestamp + ",v1=" + signature },
      body: payload,
    });
    const first = await stripeWebhook(makeRequest());
    const retry = await stripeWebhook(makeRequest());
    assert.equal(first.status, 200);
    assert.equal(retry.status, 200);
    assert.deepEqual(recordedAmounts, [3000, 3000]);
  } finally {
    restoreEnv();
  }
});

test("Taximeter webhook accepts a valid signed event and delegates replay protection to the database", async () => {
  configureEnv();
  const meterSecret = "taxiya-test-meter-secret-with-more-than-32-characters";
  let rpcPayload;
  let replay = false;
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    if (url.includes("/rest/v1/taximeter_devices?")) {
      return json([{ provider: "spartan_titan", webhook_secret: meterSecret, active_trip_id: tripId }]);
    }
    if (url.includes("/rest/v1/rpc/record_verified_taximeter_reading")) {
      rpcPayload = JSON.parse(init.body);
      if (replay && JSON.parse(init.body).p_fare_cents === 1234) return json("duplicate");
      if (replay) return new Response("Taximeter event identifier was already used", { status: 409 });
      return json("recorded");
    }
    throw new Error("Unexpected request: " + url);
  };
  try {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const event = {
      provider: "spartan_titan", event_id: "meter-event-0001", trip_id: tripId,
      state: "stopped", fare_cents: 1234, currency: "EUR",
      started_at: new Date(Date.now() - 600000).toISOString(),
      ended_at: new Date().toISOString(),
    };
    const payload = JSON.stringify(event);
    const signature = createHmac("sha256", meterSecret).update(timestamp + "." + payload).digest("hex");
    const makeRequest = (sig = signature) => new Request("https://taxiya.test/api/taximeter/webhook", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-taxiya-device-id": "meter-001",
        "x-taxiya-timestamp": timestamp,
        "x-taxiya-signature": sig,
      },
      body: payload,
    });
    const accepted = await taximeterWebhook(makeRequest());
    assert.equal(accepted.status, 200);
    assert.equal(rpcPayload.p_provider_event_id, "meter-event-0001");
    assert.equal(rpcPayload.p_fare_cents, 1234);
    replay = true;
    const duplicate = await taximeterWebhook(makeRequest());
    assert.equal(duplicate.status, 200);
    assert.deepEqual(await duplicate.json(), { accepted: true, result: "duplicate" });

    const alteredEvent = { ...event, fare_cents: 1235 };
    const alteredPayload = JSON.stringify(alteredEvent);
    const alteredSignature = createHmac("sha256", meterSecret).update(timestamp + "." + alteredPayload).digest("hex");
    const altered = await taximeterWebhook(new Request("https://taxiya.test/api/taximeter/webhook", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-taxiya-device-id": "meter-001",
        "x-taxiya-timestamp": timestamp,
        "x-taxiya-signature": alteredSignature,
      },
      body: alteredPayload,
    }));
    assert.equal(altered.status, 409);
  } finally {
    restoreEnv();
  }
});

test("Taximeter webhook rejects expired signatures before accessing the device registry", async () => {
  configureEnv();
  let called = false;
  globalThis.fetch = async () => { called = true; throw new Error("Device registry must not be queried"); };
  try {
    const stale = String(Math.floor(Date.now() / 1000) - 600);
    const response = await taximeterWebhook(new Request("https://taxiya.test/api/taximeter/webhook", {
      method: "POST",
      headers: {
        "x-taxiya-device-id": "meter-001",
        "x-taxiya-timestamp": stale,
        "x-taxiya-signature": "0".repeat(64),
      },
      body: "{}",
    }));
    assert.equal(response.status, 401);
    assert.equal(called, false);
  } finally {
    restoreEnv();
  }
});


test("Cancellation fee uses a new Stripe idempotency key only when the saved card changes", async () => {
  configureEnv({ TAXIYA_CANCELLATION_FEE_APPROVED: "true" });
  const keys = [];
  let paymentMethod = "pm_test_old";
  let cancellationStatus = "pending";
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    if (url.endsWith("/auth/v1/user")) return json({ id: passengerId });
    if (url.includes("/rest/v1/rpc/cancel_my_trip_request")) {
      assert.equal(JSON.parse(init.body).p_apply_cancellation_fee, true);
      return json({ cancelled: true, fee_required: true, fee_status: cancellationStatus });
    }
    if (url.includes("/rest/v1/profiles?select=stripe_customer_id")) {
      return json([{ stripe_customer_id: "cus_test_passenger", stripe_default_payment_method_id: paymentMethod }]);
    }
    if (url.endsWith("/v1/payment_intents") && init.method === "POST") {
      keys.push(new Headers(init.headers).get("Idempotency-Key"));
      const form = new URLSearchParams(init.body);
      assert.equal(form.get("amount"), "500");
      assert.equal(form.get("currency"), "eur");
      assert.equal(form.get("payment_method"), paymentMethod);
      return json({ id: "pi_test_cancel_" + paymentMethod, status: "succeeded" });
    }
    if (url.includes("/rest/v1/trips?id=eq.") && init.method === "PATCH") {
      const update = JSON.parse(init.body);
      assert.equal(update.cancellation_fee_status, "paid");
      return json([{ id: tripId }]);
    }
    throw new Error("Unexpected request: " + url);
  };
  try {
    const first = await cancelTrip(request("https://taxiya.test/api/trips/cancel", { trip_id: tripId }, {
      authorization: "Bearer passenger-token",
    }));
    assert.equal(first.status, 200);
    cancellationStatus = "failed";
    paymentMethod = "pm_test_new";
    const retry = await cancelTrip(request("https://taxiya.test/api/trips/cancel", { trip_id: tripId }, {
      authorization: "Bearer passenger-token",
    }));
    assert.equal(retry.status, 200);
    assert.equal(keys.length, 2);
    assert.notEqual(keys[0], keys[1]);
    assert.ok(keys[0].includes("pm_test_old"));
    assert.ok(keys[1].includes("pm_test_new"));
  } finally {
    restoreEnv();
  }
});


test("Cancellation remains available but does not charge the EUR 5 fee before explicit approval", async () => {
  configureEnv({ TAXIYA_CANCELLATION_FEE_APPROVED: "false" });
  let stripeCalled = false;
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    if (url.endsWith("/auth/v1/user")) return json({ id: passengerId });
    if (url.includes("/rest/v1/rpc/cancel_my_trip_request")) {
      assert.equal(JSON.parse(init.body).p_apply_cancellation_fee, false);
      return json({ cancelled: true, fee_required: false, fee_status: "none" });
    }
    if (url.includes("api.stripe.com")) stripeCalled = true;
    throw new Error("No card or Stripe call should be needed when fee is disabled: " + url);
  };
  try {
    const response = await cancelTrip(request("https://taxiya.test/api/trips/cancel", { trip_id: tripId }, {
      authorization: "Bearer passenger-token",
    }));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { cancelled: true, fee_charged: false, fee_cents: 0 });
    assert.equal(stripeCalled, false);
  } finally {
    restoreEnv();
  }
});


test("Vehicle map independently rejects stale GPS and vehicles outside the 15 km radius", async () => {
  for (const mode of ["stale", "outside-radius"]) {
    configureEnv();
    let vehicleQueryCalled = false;
    globalThis.fetch = async (input) => {
      const url = String(input);
      if (url.endsWith("/auth/v1/user")) return json({ id: passengerId });
      if (url.includes("/rest/v1/profiles?select=role")) return json([{ role: "passenger" }]);
      if (url.includes("/rest/v1/vehicle_locations?")) {
        return json([{
          vehicle_id: vehicleId, driver_id: driverId,
          latitude: mode === "stale" ? 37.3891 : 37.54,
          longitude: -5.9845,
          updated_at: mode === "stale" ? new Date(Date.now() - 180_000).toISOString() : new Date().toISOString(),
        }]);
      }
      if (url.includes("/rest/v1/vehicles?")) {
        vehicleQueryCalled = true;
        return json([{ id: vehicleId, driver_id: driverId, service_type: "taxi", make: "Test", model: "Taxi", service_province: "Sevilla" }]);
      }
      throw new Error("Unexpected request: " + url);
    };
    try {
      const response = await nearbyVehicles(new Request(
        "https://taxiya.test/api/vehicles/nearby?lat=37.3891&lng=-5.9845&province=Sevilla&service=all",
        { headers: { authorization: "Bearer passenger-token" } },
      ));
      assert.equal(response.status, 200);
      assert.equal((await response.json()).count, 0, mode);
      assert.equal(vehicleQueryCalled, mode === "outside-radius", mode);
    } finally {
      restoreEnv();
    }
  }
});

test("Vehicle approval remains blocked when any required Taxi document is missing", async () => {
  configureEnv({ TAXIYA_ADMIN_EMAILS: "admin@taxiya.test" });
  let vehicleUpdated = false;
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    if (url.endsWith("/auth/v1/user")) {
      return json({ id: "77777777-7777-4777-8777-777777777777", email: "admin@taxiya.test", email_confirmed_at: new Date().toISOString() });
    }
    if (url.includes("/rest/v1/vehicles?select=id,service_type,verification_status")) {
      return json([{ id: vehicleId, service_type: "taxi", verification_status: "pending" }]);
    }
    if (url.includes("/rest/v1/documents?select=document_type")) return json([
      { document_type: "driver_identity" },
      { document_type: "driving_license" },
      { document_type: "taxi_license" },
      { document_type: "vehicle_registration" },
      { document_type: "insurance" },
    ]);
    if (url.includes("/rest/v1/vehicles?id=eq.") && init.method === "PATCH") vehicleUpdated = true;
    throw new Error("Unexpected request: " + url);
  };
  try {
    const response = await reviewDriverVerification(request("https://taxiya.test/api/admin/driver-verification", {
      action: "review_vehicle", vehicle_id: vehicleId, decision: "approved",
      checklist: { local_compliance_verified: true },
    }, { authorization: "Bearer admin-token" }));
    assert.equal(response.status, 409);
    assert.equal(vehicleUpdated, false);
  } finally {
    restoreEnv();
  }
});


test("Taxi booking fails closed when Google reverse-geocoding is not configured", async () => {
  configureEnv({ GOOGLE_MAPS_SERVER_API_KEY: "" });
  let tripCreated = false;
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    if (url.endsWith("/auth/v1/user")) return json({ id: passengerId });
    if (url.includes("/rest/v1/profiles?select=role,stripe_customer_id")) {
      return json([{ role: "passenger", stripe_customer_id: "cus_test_passenger", stripe_default_payment_method_id: "pm_test_card" }]);
    }
    if (url.includes("/rest/v1/trips?on_conflict=id") && init.method === "POST") tripCreated = true;
    throw new Error("GPS verification must fail closed without a Google key");
  };
  try {
    const response = await createTrip(request("https://taxiya.test/api/trips/book", {
      action: "taxi_create", request_id: tripId, service_type: "taxi",
      pickup_address: "Puerta del Sol, Madrid", destination_address: "Atocha, Madrid",
      pickup_province: "Madrid", pickup_latitude: 40.4168, pickup_longitude: -3.7038,
    }, { authorization: "Bearer passenger-token" }));
    assert.equal(response.status, 503);
    assert.equal(tripCreated, false);
  } finally {
    restoreEnv();
  }
});

test("VTC quotes are rejected when the pickup province has no approved tariff", async () => {
  configureEnv({ VTC_TARIFFS_JSON: JSON.stringify({
    Madrid: { base_fare_cents: 300, per_km_cents: 120, per_minute_cents: 20, minimum_fare_cents: 500 },
  }) });
  let externalMapsCalled = false;
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.endsWith("/auth/v1/user")) return json({ id: passengerId });
    if (url.includes("/rest/v1/profiles?select=role,stripe_customer_id")) {
      return json([{ role: "passenger", stripe_customer_id: "cus_test_passenger", stripe_default_payment_method_id: "pm_test_card" }]);
    }
    if (url.includes("maps.googleapis.com")) externalMapsCalled = true;
    throw new Error("No tariff means no route calculation");
  };
  try {
    const response = await createTrip(request("https://taxiya.test/api/trips/book", {
      action: "quote", service_type: "vtc",
      pickup_address: "Alicante", destination_address: "Valencia",
      pickup_province: "Alicante", pickup_latitude: 38.3452, pickup_longitude: -0.481,
    }, { authorization: "Bearer passenger-token" }));
    assert.equal(response.status, 503);
    assert.equal(externalMapsCalled, false);
  } finally {
    restoreEnv();
  }
});


test("Stripe Connect creates one Spanish Express payout account with transfer capability", async () => {
  configureEnv();
  const calls = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    if (url.endsWith("/auth/v1/user")) {
      return json({ id: driverId, email: "driver@taxiya.test", email_confirmed_at: new Date().toISOString() });
    }
    if (url.includes("/rest/v1/profiles?select=id,role,stripe_account_id")) {
      return json([{ id: driverId, role: "driver", stripe_account_id: null }]);
    }
    if (url.endsWith("/v1/accounts") && init.method === "POST") {
      const form = new URLSearchParams(init.body);
      calls.push({
        key: new Headers(init.headers).get("Idempotency-Key"),
        type: form.get("type"), country: form.get("country"),
        transfers: form.get("capabilities[transfers][requested]"),
        businessType: form.get("business_type"),
      });
      return json({ id: "acct_test_taxiya_driver" });
    }
    if (url.includes("/rest/v1/profiles?id=eq.") && init.method === "PATCH") {
      assert.deepEqual(JSON.parse(init.body), { stripe_account_id: "acct_test_taxiya_driver" });
      return json([{ id: driverId, stripe_account_id: "acct_test_taxiya_driver" }]);
    }
    if (url.endsWith("/v1/account_links") && init.method === "POST") {
      const form = new URLSearchParams(init.body);
      assert.equal(form.get("account"), "acct_test_taxiya_driver");
      assert.equal(form.get("type"), "account_onboarding");
      return json({ url: "https://connect.stripe.test/onboarding" });
    }
    throw new Error("Unexpected request: " + url);
  };
  try {
    const response = await createConnectAccount(new Request("https://taxiya.test/api/stripe/connect", {
      method: "POST", headers: { authorization: "Bearer driver-token" },
    }));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { url: "https://connect.stripe.test/onboarding" });
    assert.deepEqual(calls, [{
      key: "taxiya-connect-" + driverId,
      type: "express", country: "ES", transfers: "true", businessType: "individual",
    }]);
  } finally {
    restoreEnv();
  }
});

test("Stripe Connect status requires a driver and confirms both payouts and transfers", async () => {
  configureEnv();
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.endsWith("/auth/v1/user")) return json({ id: driverId });
    if (url.includes("/rest/v1/profiles?select=role,stripe_account_id")) {
      return json([{ role: "driver", stripe_account_id: "acct_test_taxiya_driver" }]);
    }
    if (url.endsWith("/v1/accounts/acct_test_taxiya_driver")) {
      return json({ payouts_enabled: true, details_submitted: true, capabilities: { transfers: "active" } });
    }
    throw new Error("Unexpected request: " + url);
  };
  try {
    const response = await getConnectStatus(new Request("https://taxiya.test/api/stripe/connect/status", {
      headers: { authorization: "Bearer driver-token" },
    }));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      payouts_enabled: true, details_submitted: true, transfers_active: true,
    });
  } finally {
    restoreEnv();
  }
});


test("Closed beta gate rejects wrong access keys without setting a session cookie", async () => {
  configureEnv({ TAXIYA_BETA_ACCESS_KEY: "test-beta-access-key-with-at-least-32-characters" });
  process.env.NODE_ENV = "test";
  delete process.env.TAXIYA_PUBLIC_LAUNCH_APPROVED;
  try {
    const response = await betaAccess(request("https://taxiya.test/api/beta-access", { access_key: "wrong-key" }));
    assert.equal(response.status, 401);
    assert.equal(response.headers.get("set-cookie"), null);
  } finally {
    restoreEnv();
  }
});

test("Closed beta gate grants an HttpOnly cookie and blocks uninvited page and API requests", async () => {
  configureEnv({ TAXIYA_BETA_ACCESS_KEY: "test-beta-access-key-with-at-least-32-characters" });
  process.env.NODE_ENV = "test";
  delete process.env.TAXIYA_PUBLIC_LAUNCH_APPROVED;
  try {
    const access = await betaAccess(request("https://taxiya.test/api/beta-access", {
      access_key: "test-beta-access-key-with-at-least-32-characters",
    }));
    assert.equal(access.status, 200);
    const cookie = access.headers.get("set-cookie");
    assert.ok(cookie?.includes("HttpOnly"));
    assert.ok(cookie?.includes("SameSite=Strict"));
    const cookiePair = cookie.split(";")[0];

    const deniedPage = closedBetaProxy(new Request("https://taxiya.test/"));
    assert.equal(deniedPage.status, 307);
    assert.equal(deniedPage.headers.get("location"), "https://taxiya.test/beta-access");

    const deniedApi = closedBetaProxy(new Request("https://taxiya.test/api/trips/book", { method: "POST" }));
    assert.equal(deniedApi.status, 403);

    const allowedPage = closedBetaProxy(new Request("https://taxiya.test/", {
      headers: { cookie: cookiePair },
    }));
    assert.equal(allowedPage.status, 200);
    assert.equal(allowedPage.headers.get("cache-control"), "no-store");

    const signedWebhook = closedBetaProxy(new Request("https://taxiya.test/api/stripe/webhook", { method: "POST" }));
    assert.equal(signedWebhook.status, 200);
  } finally {
    restoreEnv();
  }
});
