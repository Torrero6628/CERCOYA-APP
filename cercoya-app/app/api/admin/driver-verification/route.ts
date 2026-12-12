import { NextResponse } from "next/server";
import { DRIVER_REQUIRED_DOCUMENTS, REQUIRE_LOCAL_COMPLIANCE_REVIEW } from "@/lib/service-policy";

const BUCKET = "taxiya-driver-documents";
type User = { id: string; email?: string; email_confirmed_at?: string | null; confirmed_at?: string | null };

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

function config() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const admins = (process.env.TAXIYA_ADMIN_EMAILS || "").split(",").map((email) => email.trim().toLowerCase()).filter(Boolean);
  if (!supabaseUrl || !anonKey || !serviceKey) return null;
  return { supabaseUrl, anonKey, serviceKey, admins };
}

async function authorize(request: Request) {
  const cfg = config();
  if (!cfg) return { error: "Admin verification is not configured.", status: 503 as const };
  if (cfg.admins.length === 0) return { error: "Set TAXIYA_ADMIN_EMAILS in the server environment before using the review panel.", status: 503 as const };
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) return { error: "Authentication required.", status: 401 as const };
  const response = await fetch(cfg.supabaseUrl + "/auth/v1/user", {
    headers: { apikey: cfg.anonKey, Authorization: "Bearer " + token },
    cache: "no-store",
  });
  if (!response.ok) return { error: "Invalid session.", status: 401 as const };
  const user = await response.json() as User;
  const email = user.email?.trim().toLowerCase();
  if (!user.id || !email || !(user.email_confirmed_at || user.confirmed_at) || !cfg.admins.includes(email)) {
    return { error: "Administrator access required.", status: 403 as const };
  }
  return { cfg, user };
}

async function signedUrl(cfg: NonNullable<ReturnType<typeof config>>, path: string) {
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  const response = await fetch(cfg.supabaseUrl + "/storage/v1/object/sign/" + BUCKET + "/" + encoded, {
    method: "POST",
    headers: {
      apikey: cfg.serviceKey,
      Authorization: "Bearer " + cfg.serviceKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ expiresIn: 900 }),
    cache: "no-store",
  });
  if (!response.ok) return null;
  const result = await response.json() as { signedURL?: string; signedUrl?: string };
  const url = result.signedURL || result.signedUrl;
  if (!url) return null;
  return url.startsWith("http") ? url : cfg.supabaseUrl + "/storage/v1" + (url.startsWith("/") ? url : "/" + url);
}

export async function GET(request: Request) {
  const access = await authorize(request);
  if ("error" in access && typeof access.error === "string") return fail(access.error, access.status ?? 500);
  const { cfg } = access;
  try {
    const vehiclesResponse = await fetch(
      cfg.supabaseUrl + "/rest/v1/vehicles?select=id,driver_id,service_type,make,model,plate_number,permit_reference,service_province,verification_status,created_at&verification_status=eq.pending&order=created_at.asc",
      { headers: { apikey: cfg.serviceKey, Authorization: "Bearer " + cfg.serviceKey }, cache: "no-store" },
    );
    if (!vehiclesResponse.ok) return fail("Could not load vehicles awaiting verification.", 502);
    const vehicles = await vehiclesResponse.json() as Array<Record<string, unknown> & { id: string; driver_id: string }>;
    if (vehicles.length === 0) return NextResponse.json({ vehicles: [], documents: [] }, { headers: { "Cache-Control": "no-store" } });

    const ids = vehicles.map((vehicle) => vehicle.id);
    const documentsResponse = await fetch(
      cfg.supabaseUrl + "/rest/v1/documents?select=id,owner_id,vehicle_id,document_type,storage_path,review_status,review_notes,reviewed_at,created_at&vehicle_id=in.(" + ids.map(encodeURIComponent).join(",") + ")&order=created_at.desc",
      { headers: { apikey: cfg.serviceKey, Authorization: "Bearer " + cfg.serviceKey }, cache: "no-store" },
    );
    if (!documentsResponse.ok) return fail("Could not load verification documents.", 502);
    const documents = await documentsResponse.json() as Array<Record<string, unknown> & { storage_path: string | null }>;
    const withLinks = await Promise.all(documents.map(async (document) => ({
      ...document,
      signed_url: document.storage_path ? await signedUrl(cfg, document.storage_path) : null,
    })));
    return NextResponse.json({ vehicles, documents: withLinks }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return fail("Could not load the verification queue.", 500);
  }
}

export async function POST(request: Request) {
  const access = await authorize(request);
  if ("error" in access && typeof access.error === "string") return fail(access.error, access.status ?? 500);
  const { cfg, user } = access;
  try {
    const body = await request.json() as {
      action?: string;
      document_id?: string;
      vehicle_id?: string;
      decision?: string;
      notes?: string;
      checklist?: { local_compliance_verified?: boolean };
    };
    const decision = body.decision;
    if (decision !== "approved" && decision !== "rejected" && decision !== "suspended") {
      return fail("Invalid review decision.", 400);
    }
    const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 1000) : "";

    if (body.action === "review_document") {
      if (!body.document_id || !/^[0-9a-f-]{36}$/i.test(body.document_id) || decision === "suspended") {
        return fail("Invalid document review request.", 400);
      }
      const update = await fetch(
        cfg.supabaseUrl + "/rest/v1/documents?id=eq." + encodeURIComponent(body.document_id) + "&review_status=eq.pending",
        {
          method: "PATCH",
          headers: {
            apikey: cfg.serviceKey,
            Authorization: "Bearer " + cfg.serviceKey,
            "Content-Type": "application/json",
            Prefer: "return=representation",
          },
          body: JSON.stringify({ review_status: decision, review_notes: notes || null, reviewed_at: new Date().toISOString(), reviewed_by: user.id }),
          cache: "no-store",
        },
      );
      if (!update.ok) return fail("Could not save document review.", 502);
      const rows = await update.json() as Array<{ id: string }>;
      if (rows.length === 0) return fail("This document has already been reviewed.", 409);
      return NextResponse.json({ reviewed: true });
    }

    if (body.action === "review_vehicle") {
      if (!body.vehicle_id || !/^[0-9a-f-]{36}$/i.test(body.vehicle_id)) return fail("Invalid vehicle review request.", 400);
      const vehicleResponse = await fetch(
        cfg.supabaseUrl + "/rest/v1/vehicles?select=id,service_type,verification_status&id=eq." + encodeURIComponent(body.vehicle_id),
        { headers: { apikey: cfg.serviceKey, Authorization: "Bearer " + cfg.serviceKey }, cache: "no-store" },
      );
      if (!vehicleResponse.ok) return fail("Could not load vehicle.", 502);
      const vehicles = await vehicleResponse.json() as Array<{ id: string; service_type: string }>;
      const vehicle = vehicles[0];
      if (!vehicle) return fail("Vehicle not found.", 404);

      const requiredDocumentTypes = vehicle.service_type === "taxi"
        ? [...DRIVER_REQUIRED_DOCUMENTS.taxi]
        : vehicle.service_type === "vtc"
          ? [...DRIVER_REQUIRED_DOCUMENTS.vtc]
          : null;
      if (!requiredDocumentTypes) return fail("Unknown vehicle service type.", 400);
      if (decision === "approved") {
        if (REQUIRE_LOCAL_COMPLIANCE_REVIEW && body.checklist?.local_compliance_verified !== true) {
          return fail("Confirm that the applicable province-specific requirements have been checked.", 409);
        }
        const documentsResponse = await fetch(
          cfg.supabaseUrl + "/rest/v1/documents?select=document_type&vehicle_id=eq." + encodeURIComponent(vehicle.id) +
            "&review_status=eq.approved",
          { headers: { apikey: cfg.serviceKey, Authorization: "Bearer " + cfg.serviceKey }, cache: "no-store" },
        );
        if (!documentsResponse.ok) return fail("Could not verify approved vehicle documents.", 502);
        const approvedDocuments = await documentsResponse.json() as Array<{ document_type: string }>;
        const missingTypes = requiredDocumentTypes.filter((type) => !approvedDocuments.some((document) => document.document_type === type));
        if (missingTypes.length > 0) {
          return fail("Approve all required documents first: " + missingTypes.join(", "), 409);
        }
      }

      const update = await fetch(
        cfg.supabaseUrl + "/rest/v1/vehicles?id=eq." + encodeURIComponent(vehicle.id),
        {
          method: "PATCH",
          headers: {
            apikey: cfg.serviceKey,
            Authorization: "Bearer " + cfg.serviceKey,
            "Content-Type": "application/json",
            Prefer: "return=representation",
          },
          body: JSON.stringify({
            verification_status: decision,
            is_online: false,
            is_available: false,
            verified_by: user.id,
            verified_at: new Date().toISOString(),
            verification_notes: notes || null,
            verification_checklist: decision === "approved"
              ? { required_document_types: requiredDocumentTypes, local_compliance_verified: true }
              : {},
            updated_at: new Date().toISOString(),
          }),
          cache: "no-store",
        },
      );
      if (!update.ok) return fail("Could not update vehicle verification.", 502);
      const rows = await update.json() as Array<{ id: string; verification_status: string }>;
      if (rows.length === 0) return fail("Vehicle status was not updated.", 404);
      return NextResponse.json({ reviewed: true, vehicle: rows[0] });
    }

    return fail("Unknown review action.", 400);
  } catch {
    return fail("Could not save the verification decision.", 500);
  }
}
