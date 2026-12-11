import { NextResponse } from "next/server";

const stripeApi = "https://api.stripe.com/v1";

export async function GET(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const stripeKey = process.env.STRIPE_SECRET_KEY;

  if (!supabaseUrl || !anonKey || !serviceKey || !stripeKey) {
    return NextResponse.json({ error: "Payout status is not configured." }, { status: 503 });
  }

  const authorization = request.headers.get("authorization") || "";
  const accessToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!accessToken) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  try {
    const authResponse = await fetch(supabaseUrl + "/auth/v1/user", {
      headers: { apikey: anonKey, Authorization: "Bearer " + accessToken },
      cache: "no-store",
    });
    if (!authResponse.ok) return NextResponse.json({ error: "Invalid session." }, { status: 401 });
    const authUser = await authResponse.json() as { id?: string };
    if (!authUser.id) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const profileResponse = await fetch(
      supabaseUrl + "/rest/v1/profiles?select=role,stripe_account_id&id=eq." + encodeURIComponent(authUser.id),
      { headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey }, cache: "no-store" },
    );
    if (!profileResponse.ok) return NextResponse.json({ error: "Could not verify driver profile." }, { status: 502 });
    const profiles = await profileResponse.json() as Array<{ role: string; stripe_account_id: string | null }>;
    const profile = profiles[0];
    if (!profile || profile.role !== "driver") return NextResponse.json({ error: "Driver account required." }, { status: 403 });
    if (!profile.stripe_account_id) {
      return NextResponse.json({ payouts_enabled: false, details_submitted: false, transfers_active: false });
    }

    const accountResponse = await fetch(stripeApi + "/accounts/" + encodeURIComponent(profile.stripe_account_id), {
      headers: { Authorization: "Bearer " + stripeKey },
      cache: "no-store",
    });
    const account = await accountResponse.json() as {
      payouts_enabled?: boolean;
      details_submitted?: boolean;
      capabilities?: { transfers?: string };
      error?: { message?: string };
    };
    if (!accountResponse.ok) {
      return NextResponse.json({ error: account.error?.message || "Could not verify Stripe payout account." }, { status: 502 });
    }

    return NextResponse.json({
      payouts_enabled: account.payouts_enabled === true,
      details_submitted: account.details_submitted === true,
      transfers_active: account.capabilities?.transfers === "active",
    });
  } catch {
    return NextResponse.json({ error: "Could not load payout status." }, { status: 500 });
  }
}
