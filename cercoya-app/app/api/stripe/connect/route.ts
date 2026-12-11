import { NextResponse } from "next/server";

const stripeApi = "https://api.stripe.com/v1";

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "");

  if (!supabaseUrl || !anonKey || !serviceKey || !stripeKey || !appUrl) {
    return jsonError("Payment onboarding is not configured on the server.", 503);
  }

  const authorization = request.headers.get("authorization") || "";
  const accessToken = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";
  if (!accessToken) return jsonError("Authentication required.", 401);

  try {
    // Validate the access token with Supabase Auth; never trust a user ID from the browser.
    const authResponse = await fetch(supabaseUrl + "/auth/v1/user", {
      headers: { apikey: anonKey, Authorization: "Bearer " + accessToken },
      cache: "no-store",
    });
    if (!authResponse.ok) return jsonError("Your session is invalid. Please sign in again.", 401);
    const authUser = await authResponse.json() as {
      id?: string;
      email?: string;
      email_confirmed_at?: string | null;
      confirmed_at?: string | null;
    };
    if (!authUser.id || !authUser.email || !(authUser.email_confirmed_at || authUser.confirmed_at)) {
      return jsonError("A verified account email is required.", 400);
    }

    const profileResponse = await fetch(
      supabaseUrl + "/rest/v1/profiles?select=id,role,stripe_account_id&id=eq." + encodeURIComponent(authUser.id),
      { headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey }, cache: "no-store" },
    );
    if (!profileResponse.ok) return jsonError("Could not verify the driver profile.", 502);
    const profiles = await profileResponse.json() as Array<{ id: string; role: string; stripe_account_id: string | null }>;
    const profile = profiles[0];
    if (!profile || profile.role !== "driver") return jsonError("Only registered drivers can set up payouts.", 403);

    let accountId = profile.stripe_account_id;
    if (!accountId) {
      const accountForm = new URLSearchParams();
      accountForm.set("type", "express");
      accountForm.set("country", "ES");
      accountForm.set("email", authUser.email);
      accountForm.set("capabilities[transfers][requested]", "true");
      accountForm.set("business_type", "individual");
      accountForm.set("metadata[taxiya_user_id]", authUser.id);

      const accountResponse = await fetch(stripeApi + "/accounts", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + stripeKey,
          "Content-Type": "application/x-www-form-urlencoded",
          "Idempotency-Key": "taxiya-connect-" + authUser.id,
        },
        body: accountForm,
        cache: "no-store",
      });
      const account = await accountResponse.json() as { id?: string; error?: { message?: string } };
      if (!accountResponse.ok || !account.id) {
        return jsonError(account.error?.message || "Stripe could not create the connected account.", 502);
      }
      accountId = account.id;

      const saveResponse = await fetch(
        supabaseUrl + "/rest/v1/profiles?id=eq." + encodeURIComponent(authUser.id) + "&stripe_account_id=is.null",
        {
          method: "PATCH",
          headers: {
            apikey: serviceKey,
            Authorization: "Bearer " + serviceKey,
            "Content-Type": "application/json",
            Prefer: "return=representation",
          },
          body: JSON.stringify({ stripe_account_id: accountId }),
          cache: "no-store",
        },
      );
      if (!saveResponse.ok) return jsonError("The payout account was created but could not be linked. Contact support before retrying.", 502);
      const savedProfiles = await saveResponse.json() as Array<{ id: string; stripe_account_id: string }>;
      if (!savedProfiles.some((saved) => saved.id === authUser.id && saved.stripe_account_id === accountId)) {
        const verifyResponse = await fetch(
          supabaseUrl + "/rest/v1/profiles?select=stripe_account_id&id=eq." + encodeURIComponent(authUser.id),
          { headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey }, cache: "no-store" },
        );
        if (!verifyResponse.ok) return jsonError("Could not confirm the linked payout account. Contact support before retrying.", 502);
        const verifiedProfiles = await verifyResponse.json() as Array<{ stripe_account_id: string | null }>;
        if (verifiedProfiles[0]?.stripe_account_id !== accountId) {
          return jsonError("A different payout account is already linked. Contact TAXIYA support.", 409);
        }
      }
    }

    const linkForm = new URLSearchParams();
    linkForm.set("account", accountId);
    linkForm.set("type", "account_onboarding");
    linkForm.set("refresh_url", appUrl + "/driver/payouts/refresh");
    linkForm.set("return_url", appUrl + "/driver/payouts/return");

    const linkResponse = await fetch(stripeApi + "/account_links", {
      method: "POST",
      headers: { Authorization: "Bearer " + stripeKey, "Content-Type": "application/x-www-form-urlencoded" },
      body: linkForm,
      cache: "no-store",
    });
    const link = await linkResponse.json() as { url?: string; error?: { message?: string } };
    if (!linkResponse.ok || !link.url) {
      return jsonError(link.error?.message || "Stripe could not create the onboarding link.", 502);
    }

    return NextResponse.json({ url: link.url });
  } catch {
    return jsonError("Could not start secure payout onboarding. Please try again.", 500);
  }
}
