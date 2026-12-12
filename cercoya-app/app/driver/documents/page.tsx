"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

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
    types: { driver_identity: "Documento de identidad", taxi_license: "Licencia de taxi", vtc_authorization: "Autorización VTC", vehicle_registration: "Permiso de circulación", insurance: "Seguro del vehículo", itv: "ITV", other: "Otro documento" },
  },
  ru: {
    title: "Документы водителя", subtitle: "Загрузи документы на каждый автомобиль для проверки разрешений TAXIYA.",
    login: "Войди в аккаунт, чтобы управлять документами.", loading: "Загрузка…", vehicle: "Автомобиль", type: "Тип документа",
    file: "Файл (PDF, JPG, PNG или WebP; максимум 10 МБ)", upload: "Отправить на проверку", uploading: "Загружаем…",
    empty: "Сначала зарегистрируй автомобиль.", noDocs: "Ты ещё не отправлял документы.",
    pending: "Ожидает проверки", approved: "Одобрен", rejected: "Отклонён", error: "Не удалось выполнить операцию.",
    success: "Документ безопасно отправлен. Автомобиль останется на проверке до решения TAXIYA.",
    back: "Назад в кабинет", note: "Документы хранятся в закрытом хранилище. Доступ есть только у тебя и уполномоченных сотрудников.",
    types: { driver_identity: "Документ личности", taxi_license: "Лицензия такси", vtc_authorization: "Разрешение VTC", vehicle_registration: "Регистрация автомобиля", insurance: "Страховка автомобиля", itv: "Техосмотр ITV", other: "Другой документ" },
  },
} as const;

export default function DriverDocumentsPage() {
  const [language, setLanguage] = useState<"es" | "ru">("es");
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [documents, setDocuments] = useState<DriverDocument[]>([]);
  const [vehicleId, setVehicleId] = useState("");
  const [documentType, setDocumentType] = useState("driver_identity");
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const t = labels[language];

  async function loadDocuments() {
    const raw = localStorage.getItem("taxiya_session");
    if (!raw) { setMessage(t.login); setLoading(false); return; }
    let token = "";
    try { token = (JSON.parse(raw) as { access_token?: string }).access_token || ""; } catch { /* invalid local session */ }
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
  }

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => { void loadDocuments(); });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const selectedVehicle = vehicles.find((vehicle) => vehicle.id === vehicleId);
  const availableTypes = [
    "driver_identity",
    ...(selectedVehicle?.service_type === "taxi" ? ["taxi_license"] : []),
    ...(selectedVehicle?.service_type === "vtc" ? ["vtc_authorization"] : []),
    "vehicle_registration", "insurance", "itv", "other",
  ] as const;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!vehicleId || !file || busy) { setMessage(t.error); return; }
    const raw = localStorage.getItem("taxiya_session");
    let token = "";
    try { token = raw ? (JSON.parse(raw) as { access_token?: string }).access_token || "" : ""; } catch { /* invalid local session */ }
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
    <main className="min-h-screen bg-[#FFFBF2] px-5 py-8 text-[#28191A] sm:py-14">
      <section className="mx-auto max-w-3xl rounded-[2rem] border border-[#F2E7E3] bg-white p-6 shadow-[0_24px_70px_-35px_rgba(13,54,46,0.28)] sm:p-9">
        <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <Link href="/driver" className="text-lg font-black tracking-[0.17em] text-[#AA151B]">TAXIYA</Link>
          <div className="flex gap-1 rounded-full border border-[#E8D9D4] bg-white p-1">
            <button type="button" onClick={() => setLanguage("es")} className={language === "es" ? "rounded-full bg-[#AA151B] px-3 py-2 text-xs font-bold text-white" : "rounded-full px-3 py-2 text-xs font-bold"}>ES</button>
            <button type="button" onClick={() => setLanguage("ru")} className={language === "ru" ? "rounded-full bg-[#AA151B] px-3 py-2 text-xs font-bold text-white" : "rounded-full px-3 py-2 text-xs font-bold"}>RU</button>
          </div>
        </header>
        <h1 className="text-3xl font-black tracking-tight">{t.title}</h1>
        <p className="mt-2 text-sm leading-6 text-[#64766f]">{t.subtitle}</p>
        <p className="mt-4 rounded-xl bg-[#FFF9E6] p-4 text-xs leading-5 text-[#6D5140]">{t.note}</p>
        {loading ? <p className="mt-7 text-sm">{t.loading}</p> : vehicles.length === 0 ? <p className="mt-7 text-sm">{t.empty}</p> : <>
          <form onSubmit={submit} className="mt-7 space-y-4">
            <label className="block text-sm font-bold">{t.vehicle}
              <select value={vehicleId} onChange={(event) => { setVehicleId(event.target.value); setDocumentType("driver_identity"); }} className="mt-2 w-full rounded-xl border border-[#E8D9D4] bg-white px-4 py-3.5 text-sm">
                {vehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.service_type.toUpperCase()} · {vehicle.make} {vehicle.model} · {vehicle.plate_number}</option>)}
              </select>
            </label>
            <label className="block text-sm font-bold">{t.type}
              <select value={documentType} onChange={(event) => setDocumentType(event.target.value)} className="mt-2 w-full rounded-xl border border-[#E8D9D4] bg-white px-4 py-3.5 text-sm">
                {availableTypes.map((type) => <option key={type} value={type}>{t.types[type as keyof typeof t.types]}</option>)}
              </select>
            </label>
            <label className="block text-sm font-bold">{t.file}
              <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" onChange={(event) => setFile(event.target.files?.[0] || null)} required className="mt-2 block w-full rounded-xl border border-[#E8D9D4] bg-white p-3 text-sm" />
            </label>
            <button type="submit" disabled={busy || !file} className="w-full rounded-xl bg-[#AA151B] px-5 py-4 font-extrabold text-white disabled:opacity-60">{busy ? t.uploading : t.upload}</button>
            {message && <p role="status" className="rounded-xl bg-[#FFF4C2] p-4 text-sm leading-6 text-[#870F16]">{message}</p>}
          </form>
          <div className="mt-9 border-t border-[#F2E7E3] pt-6">
            <h2 className="text-lg font-extrabold">{language === "ru" ? "Отправленные документы" : "Documentos enviados"}</h2>
            {documents.length === 0 ? <p className="mt-3 text-sm text-[#64766f]">{t.noDocs}</p> : <ul className="mt-4 space-y-3">
              {documents.map((document) => <li key={document.id} className="rounded-xl border border-[#E8D9D4] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold">{t.types[document.document_type as keyof typeof t.types] || document.document_type}</p>
                  <span className="rounded-full bg-[#FFF4C2] px-3 py-1 text-xs font-bold">{document.review_status === "approved" ? t.approved : document.review_status === "rejected" ? t.rejected : t.pending}</span>
                </div>
                {document.review_notes && <p className="mt-2 text-xs text-[#8B7774]">{document.review_notes}</p>}
              </li>)}
            </ul>}
          </div>
        </>}
        <Link href="/driver" className="mt-8 inline-block text-sm font-bold text-[#AA151B] hover:underline">← {t.back}</Link>
      </section>
    </main>
  );
}
