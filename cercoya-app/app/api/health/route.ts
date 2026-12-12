import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const has = (...names: string[]) => names.every((name) => Boolean(process.env[name]?.trim()));

export async function GET() {
  const supabase = has("NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY");
  const serviceAccess = has("NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY");
  const stripe = has("STRIPE_SECRET_KEY");
  const appUrl = has("NEXT_PUBLIC_APP_URL");

  return NextResponse.json(
    {
      app: "TAXIYA",
      country: "ES",
      status: "ok",
      deployment: process.env.VERCEL_ENV || process.env.NODE_ENV || "unknown",
      features: {
        passengerAndDriverAccounts: supabase,
        tripRequests: supabase && serviceAccess,
        passengerCardSetup: supabase && serviceAccess && stripe && appUrl,
        tripPaymentsAndDriverPayouts: supabase && serviceAccess && stripe && appUrl,
        stripeWebhook: serviceAccess && stripe && has("STRIPE_WEBHOOK_SECRET"),
        vtcRouteQuotes:
          supabase &&
          serviceAccess &&
          has("TAXIYA_QUOTE_SIGNING_SECRET", "GOOGLE_MAPS_SERVER_API_KEY", "VTC_TARIFFS_JSON"),
      },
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
