import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

const COOKIE_NAME = "taxiya_beta_access";

function betaCookieValue(secret: string) {
  return createHmac("sha256", secret).update("TAXIYA_CLOSED_BETA_ACCESS_V1").digest("base64url");
}

export async function POST(request: Request) {
  const secret = process.env.TAXIYA_BETA_ACCESS_KEY?.trim() || "";
  if (secret.length < 32) {
    return NextResponse.json({ error: "Closed beta access is not configured." }, { status: 503 });
  }

  let body: { access_key?: unknown };
  try {
    body = await request.json() as { access_key?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const supplied = typeof body.access_key === "string" ? Buffer.from(body.access_key) : Buffer.alloc(0);
  const expected = Buffer.from(secret);
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    return NextResponse.json({ error: "Access key is incorrect." }, { status: 401 });
  }

  const response = NextResponse.json({ success: true });
  response.headers.append(
    "Set-Cookie",
    COOKIE_NAME + "=" + betaCookieValue(secret) +
      "; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800" +
      (process.env.NODE_ENV === "production" ? "; Secure" : ""),
  );
  response.headers.set("Cache-Control", "no-store");
  return response;
}
