"use client";

import { getTaxiyaSession } from "@/lib/taxiya-session";

import Link from "next/link";
import { useTaxiyaLanguage } from "@/lib/use-taxiya-language";
import { useCallback, useEffect, useState, type FormEvent } from "react";

type Vehicle = { id: string; service_type: "taxi" | "vtc"; make: string; model: string; plate_number: string; verification_status: string };
type DriverDocument = { id: string; vehicle_id: string | null; document_type: string; review_status: "pending" | "approved" | "rejected"; review_notes: string | null; created_at: string };

const labels = {
  es: {
    title: "Documentación del conductor", subtitle: "Sube los documentos de cada vehículo para que TAXIYA pueda revisar sus permisos.",
    login: "Inicia sesión para gestionar tus documentos.", loading: "Cargando…", vehicle: "Vehículo", type: "Tipo de documento",
    file: "Archivo (PDF, JPG, PNG o WebP; máximo 10 MB)", upload: "Enviar para revisión", uploading: "Subiendo…",
    empty: "Primero registra un vehículo.", noDocs: "Todavía no has enviado documentos.",
    pending: "Pendiente de revisión", approved: "Aprobado", rejected: "Rechazado", error: "No se pudo completar la operación.",
    success: "Documento enviado de forma segura. El vehículo permanece pendiente hasta que TAXIYA revise la documentación.",
    back: "Volver al panel", note: "Los documentos se guardan en un almacenamiento privado. Solo tú y el personal autorizado pueden revisarlos.",
    types: { driver_identity: "Documento de identidad", driving_license: "Permiso de conducir", taxi_license: "Licencia de taxi", vtc_authorization: "Autorización VTC", vehicle_registration: "Permiso de circulación", insurance: "Seguro del vehículo", itv: "ITV", other: "Otro documento" },
  },
  en: {
    title: "Driver documents", subtitle: "Upload documents for each vehicle so TAXIYA can verify its permits.",
    login: "Sign in to manage your documents.", loading: "Loading…", vehicle: "Vehicle", type: "Document type",
    file: "File (PDF, JPG, PNG or WebP; maximum 10 MB)", upload: "Submit for review", uploading: "Uploading…",
    empty: "Register a vehicle first.", noDocs: "You haven't submitted any documents yet.",
    pending: "Pending review", approved: "Approved", rejected: "Rejected", error: "The operation could not be completed.",
    success: "Document uploaded securely. The vehicle remains pending until TAXIYA reviews the documents.",
    back: "Back to dashboard", note: "Documents are stored privately. Only you and authorised staff can review them.",
    types: { driver_identity: "Identity document", driving_license: "Driving licence", taxi_license: "Taxi licence", vtc_authorization: "VTC authorisation", vehicle_registration: "Vehicle registration", insurance: "Vehicle insurance", itv: "Vehicle inspection (ITV)", other: "Other document" },
  },
  ru: {
    title: "Документы водителя", subtitle: "Загрузи документы на каждый автомобиль для проверки разрешений TAXIYA.",
    login: "Войди в аккаунт, чтобы управлять документами.", loading: "Загрузка…", vehicle: "Автомобиль", type: "Тип документа",
    file: "Файл (PDF, JPG, PNG или WebP; максимум 10 МБ)", upload: "Отправить на проверку", uploading: "Загружаем…",
    empty: "Сначала зарегистрируй автомобиль.", noDocs: "Ты ещё не отправлял документы.",
    pending: "Ожидает проверки", approved: "Одобрен", rejected: "Отклонён", error: "Не удалось выполнить операцию.",
    success: "Документ безопасно отправлен. Автомобиль останется на проверке до решения TAXIYA.",
    back: "Назад в кабинет", note: "Документы хранятся в закрытом хранилище. Доступ есть только у тебя и уполномоченных сотрудников.",
    types: { driver_identity: "Документ личности", driving_license: "Водительское удостоверение", taxi_license: "Лицензия такси", vtc_authorization: "Разрешение VTC", vehicle_registration: "Регистрация автомобиля", insurance: "Страховка автомобиля", itv: "Техосмотр ITV", other: "Другой документ" },
  },
  fr: {
    title: "Documents du chauffeur", subtitle: "Téléversez les documents de chaque véhicule afin que TAXIYA puisse vérifier ses autorisations.",
    login: "Connectez-vous pour gérer vos documents.", loading: "Chargement…", vehicle: "Véhicule", type: "Type de document",
    file: "Fichier (PDF, JPG, PNG ou WebP ; 10 Mo maximum)", upload: "Envoyer pour vérification", uploading: "Envoi…",
    empty: "Enregistrez d'abord un véhicule.", noDocs: "Vous n'avez pas encore envoyé de documents.",
    pending: "En attente de vérification", approved: "Approuvé", rejected: "Refusé", error: "L'opération n'a pas pu être effectuée.",
    success: "Document envoyé de manière sécurisée. Le véhicule reste en attente jusqu'à la vérification par TAXIYA.",
    back: "Retour au tableau de bord", note: "Les documents sont conservés dans un espace privé. Seuls vous et le personnel autorisé pouvez les consulter.",
    types: { driver_identity: "Pièce d'identité", driving_license: "Permis de conduire", taxi_license: "Licence de taxi", vtc_authorization: "Autorisation VTC", vehicle_registration: "Carte grise", insurance: "Assurance du véhicule", itv: "Contrôle technique ITV", other: "Autre document" },
  },
} as const;

export default function DriverDocumentsPage() {
  const [language, setLanguage] = useTaxiyaLanguage();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [documents, setDocuments] = useState<DriverDocument[]>([]);
  const [vehicleId, setVehicleId] = useState("");
  const [documentType, setDocumentType] = useState("driver_identity");
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const t = labels[language];

  const loadDocuments = useCallback(async () => {
    const session = await getTaxiyaSession();
    const token = session?.access_token || "";
    if (!token) { setMessage(t.login); setLoading(false); return; }
    try {
      const response = await fetch("/api/driver/documents", { headers: { Authorization: "Bearer " + token }, cache: "no-store" });
      const result = await response.json() as { vehicles?: Vehicle[]; documents?: DriverDocument[]; error?: string };
      if (!response.ok) throw new Error(result.error || t.error);
      const nextVehicles = result.vehicles || [];
      setVehicles(nextVehicles);
      setDocuments(result.documents || []);
      setVehicleId((current) => current || nextVehicles[0]?.id || "");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t.error);
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => { void loadDocuments(); });
    return () => window.cancelAnimationFrame(frame);
  }, [loadDocuments]);

  const selectedVehicle = vehicles.find((vehicle) => vehicle.id === vehicleId);
  const availableTypes = [
    "driver_identity", "driving_license",
    ...(selectedVehicle?.service_type === "taxi" ? ["taxi_license"] : []),
    ...(selectedVehicle?.service_type === "vtc" ? ["vtc_authorization"] : []),
    "vehicle_registration", "insurance", "itv", "other",
  ] as const;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!vehicleId || !file || busy) { setMessage(t.error); return; }
    const session = await getTaxiyaSession();
    const token = session?.access_token || "";
    if (!token) { setMessage(t.login); return; }
    setBusy(true);
    setMessage("");
    try {
      const form = new FormData();
      form.set("vehicle_id", vehicleId);
      form.set("document_type", documentType);
      form.set("file", file);
      const response = await fetch("/api/driver/documents", { method: "POST", headers: { Authorization: "Bearer " + token }, body: form });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || t.error);
      setFile(null);
      setMessage(t.success);
      await loadDocuments();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-white px-5 py-8 text-[#AA151B] sm:py-14">
      <section className="mx-auto max-w-3xl rounded-[2rem] border border-[#AA151B]/20 bg-white p-6 shadow-[0_24px_70px_-35px_rgba(170,21,27,0.20)] sm:p-9">
        <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <Link href="/driver" className="text-lg font-black tracking-[0.17em] text-[#AA151B]">TAXIYA</Link>
          <div className="flex gap-1 rounded-full border border-[#AA151B]/20 bg-white p-1">
            {(["es", "en", "ru", "fr"] as const).map((code) => <button key={code} type="button" onClick={() => setLanguage(code)} aria-pressed={language === code} className={language === code ? "rounded-full bg-[#AA151B] px-3 py-2 text-xs font-bold text-white" : "rounded-full px-3 py-2 text-xs font-bold text-[#625B5B]"}>{code.toUpperCase()}</button>)}
          </div>
        </header>
        <h1 className="text-3xl font-black tracking-tight">{t.title}</h1>
        <p className="mt-2 text-sm leading-6 text-[#625B5B]">{t.subtitle}</p>
        <p className="mt-4 rounded-xl bg-[#F1BF00] p-4 text-xs leading-5 text-[#AA151B]">{t.note}</p>
        {loading ? <p className="mt-7 text-sm">{t.loading}</p> : vehicles.length === 0 ? <p className="mt-7 text-sm">{t.empty}</p> : <>
          <form onSubmit={submit} className="mt-7 space-y-4">
            <label className="block text-sm font-bold">{t.vehicle}
              <select value={vehicleId} onChange={(event) => { setVehicleId(event.target.value); setDocumentType("driver_identity"); }} className="mt-2 w-full rounded-xl border border-[#AA151B]/20 bg-white px-4 py-3.5 text-sm">
                {vehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.service_type.toUpperCase()} · {vehicle.make} {vehicle.model} · {vehicle.plate_number}</option>)}
              </select>
            </label>
            <label className="block text-sm font-bold">{t.type}
              <select value={documentType} onChange={(event) => setDocumentType(event.target.value)} className="mt-2 w-full rounded-xl border border-[#AA151B]/20 bg-white px-4 py-3.5 text-sm">
                {availableTypes.map((type) => <option key={type} value={type}>{t.types[type as keyof typeof t.types]}</option>)}
              </select>
            </label>
            <label className="block text-sm font-bold">{t.file}
              <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" onChange={(event) => setFile(event.target.files?.[0] || null)} required className="mt-2 block w-full rounded-xl border border-[#AA151B]/20 bg-white p-3 text-sm" />
            </label>
            <button type="submit" disabled={busy || !file} className="w-full rounded-xl bg-[#AA151B] px-5 py-4 font-extrabold text-white disabled:opacity-60">{busy ? t.uploading : t.upload}</button>
            {message && <p role="status" className="rounded-xl bg-[#FFF4C2] p-4 text-sm leading-6 text-[#870F16]">{message}</p>}
          </form>
          <div className="mt-9 border-t border-[#AA151B]/20 pt-6">
            <h2 className="text-lg font-extrabold">{language === "ru" ? "Отправленные документы" : "Documentos enviados"}</h2>
            {documents.length === 0 ? <p className="mt-3 text-sm text-[#AA151B]">{t.noDocs}</p> : <ul className="mt-4 space-y-3">
              {documents.map((document) => <li key={document.id} className="rounded-xl border border-[#AA151B]/20 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold">{t.types[document.document_type as keyof typeof t.types] || document.document_type}</p>
                  <span className="rounded-full bg-[#FFF4C2] px-3 py-1 text-xs font-bold">{document.review_status === "approved" ? t.approved : document.review_status === "rejected" ? t.rejected : t.pending}</span>
                </div>
                {document.review_notes && <p className="mt-2 text-xs text-[#AA151B]">{document.review_notes}</p>}
              </li>)}
            </ul>}
          </div>
        </>}
        <Link href="/driver" className="mt-8 inline-block text-sm font-bold text-[#AA151B] hover:underline">← {t.back}</Link>
      </section>
    </main>
  );
}
