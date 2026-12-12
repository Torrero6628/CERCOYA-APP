import { NextResponse } from "next/server";
import { launchProvinces } from "@/lib/spanish-coverage";

const has = (...names: string[]) => names.every((name) => Boolean(process.env[name]?.trim()));

function configuredVtcProvinces() {
  try {
    const tariffs = JSON.parse(process.env.VTC_TARIFFS_JSON || "") as Record<string, {
      base_fare_cents?: number;
      per_km_cents?: number;
      per_minute_cents?: number;
      minimum_fare_cents?: number;
    }>;
    return launchProvinces.filter((province) => {
      const tariff = tariffs[province];
      return Boolean(tariff) && [
        tariff.base_fare_cents,
        tariff.per_km_cents,
        tariff.per_minute_cents,
        tariff.minimum_fare_cents,
      ].every((value) => Number.isSafeInteger(value) && (value as number) >= 0) &&
        (tariff.minimum_fare_cents as number) > 0;
    });
  } catch {
    return [];
  }
}

export async function GET() {
  const supabase = has("NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY");
  const serviceAccess = has("NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY");
  const stripe = has("STRIPE_SECRET_KEY");
  const stripeWebhook = has("STRIPE_WEBHOOK_SECRET");
  const stripeKey = process.env.STRIPE_SECRET_KEY?.trim() || "";
  const stripeMode = stripeKey.startsWith("sk_live_") ? "live" : stripeKey.startsWith("sk_test_") ? "test" : "unrecognized";
  const productionDeployment = process.env.VERCEL_ENV === "production";
  const appUrl = has("NEXT_PUBLIC_APP_URL");
  const googleMaps = has("GOOGLE_MAPS_SERVER_API_KEY");
  const mapTiles = has("NEXT_PUBLIC_MAP_TILE_URL", "NEXT_PUBLIC_MAP_ATTRIBUTION");
  const adminReview = has("TAXIYA_ADMIN_EMAILS");
  const legalIdentity = has(
    "TAXIYA_LEGAL_ENTITY_NAME",
    "TAXIYA_LEGAL_NIF",
    "TAXIYA_LEGAL_ADDRESS",
    "TAXIYA_LEGAL_EMAIL",
  );
  const legalDocuments = has("TAXIYA_PRIVACY_POLICY_VERSION", "TAXIYA_TERMS_VERSION");
  const legalSignoff = process.env.TAXIYA_LEGAL_REVIEW_APPROVED?.trim().toLowerCase() === "true";
  const cancellationFeeApproved = process.env.TAXIYA_CANCELLATION_FEE_APPROVED?.trim().toLowerCase() === "true";
  const cancellationFeePublic = process.env.NEXT_PUBLIC_CANCELLATION_FEE_ENABLED?.trim().toLowerCase() === "true";
  let supabaseReachable = false;
  if (serviceAccess) {
    try {
      const probe = await fetch(process.env.NEXT_PUBLIC_SUPABASE_URL!.replace(/\/$/, "") + "/rest/v1/profiles?select=id&limit=1", {
        headers: { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY!, Authorization: "Bearer " + process.env.SUPABASE_SERVICE_ROLE_KEY! },
        cache: "no-store",
      });
      supabaseReachable = probe.ok;
    } catch {
      supabaseReachable = false;
    }
  }
  const configuredVtc = configuredVtcProvinces();
  const allVtcTariffs = configuredVtc.length === launchProvinces.length;

  const launchBlockers = [
    ...(!supabase ? ["NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY"] : []),
    ...(!serviceAccess ? ["SUPABASE_SERVICE_ROLE_KEY"] : []),
    ...(serviceAccess && !supabaseReachable ? ["Supabase production database is not reachable with service access"] : []),
    ...(!stripe ? ["STRIPE_SECRET_KEY"] : []),
    ...(!stripeWebhook ? ["STRIPE_WEBHOOK_SECRET"] : []),
    ...(!appUrl ? ["NEXT_PUBLIC_APP_URL"] : []),
    ...(productionDeployment && stripeMode !== "live" ? ["Production deployment must use a live Stripe secret key"] : []),
    ...(!has("TAXIYA_QUOTE_SIGNING_SECRET") ? ["TAXIYA_QUOTE_SIGNING_SECRET"] : []),
    ...(!googleMaps ? ["GOOGLE_MAPS_SERVER_API_KEY (Geocoding API and Routes API)"] : []),
    ...(!mapTiles ? ["NEXT_PUBLIC_MAP_TILE_URL / NEXT_PUBLIC_MAP_ATTRIBUTION (commercial map tile provider)"] : []),
    ...(!adminReview ? ["TAXIYA_ADMIN_EMAILS (verified driver-document reviewers)"] : []),
    ...(!legalIdentity ? ["TAXIYA_LEGAL_ENTITY_NAME / NIF / ADDRESS / EMAIL"] : []),
    ...(!legalDocuments ? ["TAXIYA_PRIVACY_POLICY_VERSION / TAXIYA_TERMS_VERSION"] : []),
    ...(!legalSignoff ? ["TAXIYA_LEGAL_REVIEW_APPROVED (Spanish legal review sign-off)"] : []),
    ...(!cancellationFeeApproved ? ["TAXIYA_CANCELLATION_FEE_APPROVED (owner and legal approval of the current EUR 5 cancellation fee)"] : []),
    ...(cancellationFeeApproved !== cancellationFeePublic ? ["NEXT_PUBLIC_CANCELLATION_FEE_ENABLED must match the server approval flag"] : []),
    ...(!allVtcTariffs ? ["VTC_TARIFFS_JSON (valid tariffs for all 16 launch provinces)"] : []),
  ];

  return NextResponse.json(
    {
      app: "TAXIYA",
      country: "ES",
      status: launchBlockers.length === 0 ? "ok" : "degraded",
      deployment: process.env.VERCEL_ENV || process.env.NODE_ENV || "unknown",
      features: {
        passengerAndDriverAccounts: supabase,
        databaseReachable: supabaseReachable,
        tripRequests: supabase && serviceAccess,
        passengerCardSetup: supabase && serviceAccess && stripe && appUrl,
        tripPaymentsAndDriverPayouts: supabase && serviceAccess && stripe && appUrl,
        stripeWebhook: serviceAccess && stripe && stripeWebhook,
        stripeMode,
        pickupProvinceVerification: googleMaps,
        mapTileProviderConfigured: mapTiles,
        driverDocumentReview: serviceAccess && adminReview,
        vtcRouteQuotes: supabase && serviceAccess && googleMaps &&
          has("TAXIYA_QUOTE_SIGNING_SECRET") && allVtcTariffs,
        legalIdentityConfigured: legalIdentity,
        legalDocumentsVersioned: legalDocuments,
        legalReviewSignedOff: legalSignoff,
      },
      launchConfigurationComplete: launchBlockers.length === 0,
      launchBlockers,
      configuredVtcProvinces: configuredVtc,
      requiredVtcProvinces: launchProvinces,
      checkedAt: new Date().toISOString(),
    },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
}
