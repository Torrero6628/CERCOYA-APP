import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

const COOKIE_NAME = "taxiya_beta_access";
const PUBLIC_PATHS = new Set([
  "/beta-access",
  "/api/beta-access",
  "/api/health",
  "/api/stripe/webhook",
  "/api/taximeter/webhook",
  "/manifest.webmanifest",
  "/sw.js",
]);

function cookieValue(secret: string) {
  return createHmac("sha256", secret).update("TAXIYA_CLOSED_BETA_ACCESS_V1").digest("base64url");
}

function readCookie(request: Request, name: string) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return value.join("=");
  }
  return "";
}

export function proxy(request: Request) {
  if (process.env.NODE_ENV === "development" ||
      process.env.TAXIYA_PUBLIC_LAUNCH_APPROVED?.trim().toLowerCase() === "true") {
    return NextResponse.next();
  }

  const url = new URL(request.url);
  const path = url.pathname;
  if (PUBLIC_PATHS.has(path) || path.startsWith("/_next/") ||
      path.startsWith("/taxiya-icon-") || path === "/favicon.ico") {
    return NextResponse.next();
  }

  const secret = process.env.TAXIYA_BETA_ACCESS_KEY?.trim() || "";
  if (secret.length < 32) {
    if (path.startsWith("/api/")) {
      return NextResponse.json({ error: "Closed beta access is not configured." }, { status: 503 });
    }
    return new Response("TAXIYA closed testing is locked until the access key is configured.", {
      status: 503,
      headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const supplied = Buffer.from(readCookie(request, COOKIE_NAME));
  const expected = Buffer.from(cookieValue(secret));
  if (supplied.length === expected.length && timingSafeEqual(supplied, expected)) {
    const response = NextResponse.next();
    response.headers.set("Cache-Control", "no-store");
    return response;
  }

  if (path.startsWith("/api/")) {
    return NextResponse.json({ error: "TAXIYA is available to invited testers only." }, {
      status: 403,
      headers: { "Cache-Control": "no-store" },
    });
  }

  return NextResponse.redirect(new URL("/beta-access", request.url));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
