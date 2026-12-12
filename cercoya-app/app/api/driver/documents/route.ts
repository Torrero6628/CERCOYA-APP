import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";

const BUCKET = "taxiya-driver-documents";
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MIME_TYPES = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);
const DOCUMENT_TYPES = new Set([
  "driver_identity",
  "driving_license",
  "taxi_license",
  "vtc_authorization",
  "vehicle_registration",
  "insurance",
  "itv",
  "other",
]);

type AuthenticatedUser = { id: string; email?: string };

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

function config() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !anonKey || !serviceKey) return null;
  return { supabaseUrl, anonKey, serviceKey };
}

async function authenticate(request: Request, cfg: NonNullable<ReturnType<typeof config>>) {
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) return null;
  const response = await fetch(cfg.supabaseUrl + "/auth/v1/user", {
    headers: { apikey: cfg.anonKey, Authorization: "Bearer " + token },
    cache: "no-store",
  });
  if (!response.ok) return null;
  const user = await response.json() as AuthenticatedUser;
  return user.id ? user : null;
}

function validFileSignature(bytes: Uint8Array, mime: string) {
  if (mime === "application/pdf") return bytes.length >= 5 && String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-";
  if (mime === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === "image/png") return bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v);
  if (mime === "image/webp") return bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  return false;
}

function extensionFor(mime: string) {
  return mime === "application/pdf" ? "pdf" :
    mime === "image/jpeg" ? "jpg" :
    mime === "image/png" ? "png" : "webp";
}

export async function GET(request: Request) {
  const cfg = config();
  if (!cfg) return fail("Document service is not configured.", 503);
  try {
    const user = await authenticate(request, cfg);
    if (!user) return fail("Authentication required.", 401);

    const profileResponse = await fetch(
      cfg.supabaseUrl + "/rest/v1/profiles?select=role&id=eq." + encodeURIComponent(user.id),
      { headers: { apikey: cfg.serviceKey, Authorization: "Bearer " + cfg.serviceKey }, cache: "no-store" },
    );
    if (!profileResponse.ok) return fail("Could not verify driver profile.", 502);
    const profiles = await profileResponse.json() as Array<{ role: string }>;
    if (profiles[0]?.role !== "driver") return fail("Driver account required.", 403);

    const [vehiclesResponse, documentsResponse] = await Promise.all([
      fetch(cfg.supabaseUrl + "/rest/v1/vehicles?select=id,service_type,make,model,plate_number,verification_status&driver_id=eq." + encodeURIComponent(user.id) + "&order=created_at.desc", {
        headers: { apikey: cfg.serviceKey, Authorization: "Bearer " + cfg.serviceKey }, cache: "no-store",
      }),
      fetch(cfg.supabaseUrl + "/rest/v1/documents?select=id,vehicle_id,document_type,review_status,review_notes,reviewed_at,created_at&owner_id=eq." + encodeURIComponent(user.id) + "&order=created_at.desc", {
        headers: { apikey: cfg.serviceKey, Authorization: "Bearer " + cfg.serviceKey }, cache: "no-store",
      }),
    ]);
    if (!vehiclesResponse.ok || !documentsResponse.ok) return fail("Could not load driver documents.", 502);
    const [vehicles, documents] = await Promise.all([
      vehiclesResponse.json(), documentsResponse.json(),
    ]);
    return NextResponse.json({ vehicles, documents }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return fail("Could not load driver documents.", 500);
  }
}

export async function POST(request: Request) {
  const cfg = config();
  if (!cfg) return fail("Document service is not configured.", 503);

  try {
    const user = await authenticate(request, cfg);
    if (!user) return fail("Authentication required.", 401);

    const form = await request.formData();
    const file = form.get("file");
    const vehicleId = String(form.get("vehicle_id") || "");
    const documentType = String(form.get("document_type") || "");
    if (!(file instanceof File) || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(vehicleId) ||
        !DOCUMENT_TYPES.has(documentType)) {
      return fail("Choose a vehicle, document type and file.", 400);
    }
    if (file.size < 1 || file.size > MAX_FILE_SIZE || !MIME_TYPES.has(file.type)) {
      return fail("Use a PDF, JPG, PNG or WebP file up to 10 MB.", 400);
    }

    const profileResponse = await fetch(
      cfg.supabaseUrl + "/rest/v1/profiles?select=role&id=eq." + encodeURIComponent(user.id),
      { headers: { apikey: cfg.serviceKey, Authorization: "Bearer " + cfg.serviceKey }, cache: "no-store" },
    );
    if (!profileResponse.ok) return fail("Could not verify driver profile.", 502);
    const profiles = await profileResponse.json() as Array<{ role: string }>;
    if (profiles[0]?.role !== "driver") return fail("Driver account required.", 403);

    const vehicleResponse = await fetch(
      cfg.supabaseUrl + "/rest/v1/vehicles?select=id,service_type,verification_status&id=eq." + encodeURIComponent(vehicleId) + "&driver_id=eq." + encodeURIComponent(user.id),
      { headers: { apikey: cfg.serviceKey, Authorization: "Bearer " + cfg.serviceKey }, cache: "no-store" },
    );
    if (!vehicleResponse.ok) return fail("Could not verify vehicle ownership.", 502);
    const vehicles = await vehicleResponse.json() as Array<{ id: string; service_type: string }>;
    const vehicle = vehicles[0];
    if (!vehicle) return fail("This vehicle does not belong to your account.", 404);
    if ((documentType === "taxi_license" && vehicle.service_type !== "taxi") ||
        (documentType === "vtc_authorization" && vehicle.service_type !== "vtc")) {
      return fail("The selected permit document does not match this vehicle's service type.", 400);
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!validFileSignature(bytes, file.type)) return fail("The file contents do not match the selected file format.", 400);

    const storagePath = user.id + "/" + vehicleId + "/" + documentType + "/" + randomUUID() + "." + extensionFor(file.type);
    const encodedPath = storagePath.split("/").map(encodeURIComponent).join("/");
    const upload = await fetch(cfg.supabaseUrl + "/storage/v1/object/" + BUCKET + "/" + encodedPath, {
      method: "POST",
      headers: {
        apikey: cfg.serviceKey,
        Authorization: "Bearer " + cfg.serviceKey,
        "Content-Type": file.type,
        "x-upsert": "false",
      },
      body: new Blob([bytes], { type: file.type }),
      cache: "no-store",
    });
    if (!upload.ok) return fail("Secure document upload failed.", 502);

    const vehicleUpdate = await fetch(
      cfg.supabaseUrl + "/rest/v1/vehicles?id=eq." + encodeURIComponent(vehicleId) + "&driver_id=eq." + encodeURIComponent(user.id),
      {
        method: "PATCH",
        headers: {
          apikey: cfg.serviceKey,
          Authorization: "Bearer " + cfg.serviceKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ verification_status: "pending", is_online: false, is_available: false, verified_by: null, verified_at: null, verification_notes: "New documents submitted; re-verification required.", verification_checklist: {}, updated_at: new Date().toISOString() }),
        cache: "no-store",
      },
    );
    if (!vehicleUpdate.ok) {
      await fetch(cfg.supabaseUrl + "/storage/v1/object/" + BUCKET, {
        method: "DELETE",
        headers: { apikey: cfg.serviceKey, Authorization: "Bearer " + cfg.serviceKey, "Content-Type": "application/json" },
        body: JSON.stringify({ prefixes: [storagePath] }),
        cache: "no-store",
      }).catch(() => undefined);
      return fail("Could not secure the vehicle for re-verification. The uploaded file was discarded.", 502);
    }

    const record = await fetch(cfg.supabaseUrl + "/rest/v1/documents", {
      method: "POST",
      headers: {
        apikey: cfg.serviceKey,
        Authorization: "Bearer " + cfg.serviceKey,
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify({
        owner_id: user.id,
        vehicle_id: vehicleId,
        document_type: documentType,
        storage_path: storagePath,
        review_status: "pending",
      }),
      cache: "no-store",
    });
    if (!record.ok) {
      await fetch(cfg.supabaseUrl + "/storage/v1/object/" + BUCKET, {
        method: "DELETE",
        headers: { apikey: cfg.serviceKey, Authorization: "Bearer " + cfg.serviceKey, "Content-Type": "application/json" },
        body: JSON.stringify({ prefixes: [storagePath] }),
        cache: "no-store",
      }).catch(() => undefined);
      return fail("The file was uploaded, but its review record could not be saved.", 502);
    }

    const rows = await record.json() as Array<{ id: string; review_status: string }>;
    return NextResponse.json({ uploaded: true, document: rows[0] || null }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch {
    return fail("Could not process the document upload.", 500);
  }
}
