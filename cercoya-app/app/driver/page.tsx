"use client";

import { useCallback, useEffect, useState } from "react";

type Vehicle = {
  id: string;
  service_type: "taxi" | "vtc";
  make: string;
  model: string;
  plate_number: string;
  permit_reference: string | null;
  verification_status: "pending" | "approved" | "rejected" | "suspended";
  is_available: boolean;
};

const words = {
  es: { title: "Panel del conductor", subtitle: "Gestiona tu vehículo y tu disponibilidad.", login: "Inicia sesión para acceder al panel del conductor.", loading: "Cargando tus vehículos…", empty: "No hay vehículos asociados a esta cuenta. Registra tu vehículo primero.", error: "No se pudieron cargar los datos.", refresh: "Actualizar", available: "Disponible para recibir viajes", unavailable: "No disponible", pending: "Pendiente de verificación", approved: "Verificado", rejected: "Verificación rechazada", suspended: "Suspendido", enable: "Activar disponibilidad", disable: "Dejar de recibir viajes", saving: "Guardando…", saved: "Disponibilidad actualizada.", saveError: "No se pudo cambiar la disponibilidad. Solo los vehículos verificados pueden activarse.", permit: "Permiso", back: "Volver al inicio", taxi: "Taxi", vtc: "VTC", register: "Registrar vehículo" },
  en: { title: "Driver dashboard", subtitle: "Manage your vehicle and availability.", login: "Sign in to access the driver dashboard.", loading: "Loading your vehicles…", empty: "No vehicles are linked to this account. Register a vehicle first.", error: "Could not load your information.", refresh: "Refresh", available: "Available for ride requests", unavailable: "Unavailable", pending: "Verification pending", approved: "Verified", rejected: "Verification rejected", suspended: "Suspended", enable: "Go available", disable: "Stop receiving rides", saving: "Saving…", saved: "Availability updated.", saveError: "Could not change availability. Only verified vehicles can go online.", permit: "Permit", back: "Back to home", taxi: "Taxi", vtc: "VTC", register: "Register vehicle" },
  ru: { title: "Кабинет водителя", subtitle: "Управление автомобилем и доступностью для заказов.", login: "Войдите в аккаунт, чтобы открыть кабинет водителя.", loading: "Загружаем ваши автомобили…", empty: "К этому аккаунту пока не привязаны автомобили. Сначала зарегистрируйте автомобиль.", error: "Не удалось загрузить данные.", refresh: "Обновить", available: "Доступен для заказов", unavailable: "Не доступен", pending: "Ожидает проверки", approved: "Проверен", rejected: "Проверка отклонена", suspended: "Приостановлен", enable: "Выйти на линию", disable: "Приостановить приём заказов", saving: "Сохраняем…", saved: "Доступность обновлена.", saveError: "Не удалось изменить доступность. На линию могут выходить только проверенные автомобили.", permit: "Разрешение", back: "На главную", taxi: "Такси", vtc: "VTC", register: "Зарегистрировать автомобиль" },
  fr: { title: "Espace chauffeur", subtitle: "Gérez votre véhicule et vos disponibilités.", login: "Connectez-vous pour accéder à votre espace chauffeur.", loading: "Chargement de vos véhicules…", empty: "Aucun véhicule n'est associé à ce compte. Enregistrez d'abord votre véhicule.", error: "Impossible de charger vos informations.", refresh: "Actualiser", available: "Disponible pour les demandes", unavailable: "Indisponible", pending: "Vérification en attente", approved: "Vérifié", rejected: "Vérification refusée", suspended: "Suspendu", enable: "Activer la disponibilité", disable: "Ne plus recevoir de trajets", saving: "Enregistrement…", saved: "Disponibilité mise à jour.", saveError: "Impossible de modifier la disponibilité. Seuls les véhicules vérifiés peuvent être activés.", permit: "Autorisation", back: "Accueil", taxi: "Taxi", vtc: "VTC", register: "Enregistrer un véhicule" },
} as const;

type Language = keyof typeof words;

export default function DriverPage() {
  const [language, setLanguage] = useState<Language>("es");
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const t = words[language];

  const loadVehicles = useCallback(async () => {
    setLoading(true);
    setMessage("");
    try {
      const raw = localStorage.getItem("taxiya_session");
      if (!raw) { setMessage(t.login); setVehicles([]); return; }
      const session = JSON.parse(raw) as { access_token?: string };
      if (!session.access_token) { setMessage(t.login); setVehicles([]); return; }
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
      const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!url || !key) throw new Error(t.error);
      const response = await fetch(url + "/rest/v1/vehicles?select=id,service_type,make,model,plate_number,permit_reference,verification_status,is_available&order=created_at.desc", {
        headers: { apikey: key, Authorization: "Bearer " + session.access_token },
        cache: "no-store",
      });
      if (!response.ok) throw new Error(t.error);
      setVehicles(await response.json() as Vehicle[]);
    } catch {
      setMessage(t.error);
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => { void loadVehicles(); }, [loadVehicles]);

  async function toggleAvailability(vehicle: Vehicle) {
    const raw = localStorage.getItem("taxiya_session");
    if (!raw) { setMessage(t.login); return; }
    const session = JSON.parse(raw) as { access_token?: string };
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!session.access_token || !url || !key) { setMessage(t.error); return; }
    setSaving(vehicle.id);
    setMessage("");
    try {
      const response = await fetch(url + "/rest/v1/rpc/set_vehicle_availability", {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: key, Authorization: "Bearer " + session.access_token },
        body: JSON.stringify({ p_vehicle_id: vehicle.id, p_is_available: !vehicle.is_available }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || result !== true) throw new Error(t.saveError);
      // Dispatch may assign a waiting trip immediately and turn availability
      // back off in the database. Reload the authoritative vehicle state.
      await loadVehicles();
      setMessage(t.saved);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t.saveError);
    } finally {
      setSaving(null);
    }
  }

  const statusLabel = (status: Vehicle["verification_status"]) => status === "pending" ? t.pending : status === "approved" ? t.approved : status === "rejected" ? t.rejected : t.suspended;

  return (
    <main className="min-h-screen bg-[#f5f8f6] px-5 py-8 text-[#172a25] sm:py-14">
      <div className="mx-auto max-w-3xl">
        <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <a href="/" className="text-lg font-black tracking-[0.17em] text-[#087b67]">CERCOYA</a>
          <div className="flex items-center gap-1 rounded-full border border-[#dbe7e1] bg-white p-1">
            {(["es", "en", "ru", "fr"] as const).map((code) => <button key={code} type="button" onClick={() => setLanguage(code)} className={`rounded-full px-3 py-2 text-xs font-extrabold uppercase ${language === code ? "bg-[#087b67] text-white" : "text-[#64766f]"}`}>{code}</button>)}
          </div>
        </header>
        <section className="rounded-[2rem] border border-[#e2ebe6] bg-white p-6 shadow-[0_24px_70px_-35px_rgba(13,54,46,0.28)] sm:p-9">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div><h1 className="text-3xl font-black tracking-tight">{t.title}</h1><p className="mt-2 text-sm text-[#64766f]">{t.subtitle}</p></div>
            <button type="button" onClick={() => void loadVehicles()} disabled={loading} className="rounded-xl border border-[#dce7e1] px-4 py-2.5 text-sm font-bold text-[#087b67] disabled:opacity-50">{t.refresh}</button>
          </div>
          {loading && <p className="mt-8 text-sm text-[#64766f]">{t.loading}</p>}
          {!loading && message && <p role="status" className="mt-7 rounded-xl bg-[#fff4e5] p-4 text-sm leading-6 text-[#80551b]">{message}</p>}
          {!loading && !message && vehicles.length === 0 && <div className="mt-7 rounded-xl bg-[#f0f7f3] p-5"><p className="text-sm text-[#64766f]">{t.empty}</p><a href="/register" className="mt-4 inline-block text-sm font-bold text-[#087b67] hover:underline">{t.register} →</a></div>}
          {!loading && vehicles.length > 0 && <div className="mt-7 space-y-4">
            {vehicles.map((vehicle) => <article key={vehicle.id} className="rounded-2xl border border-[#e5ede8] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="rounded-full bg-[#edf8f3] px-3 py-1 text-xs font-extrabold uppercase text-[#087b67]">{vehicle.service_type === "taxi" ? t.taxi : t.vtc}</span>
                <span className="text-xs font-bold text-[#64766f]">{statusLabel(vehicle.verification_status)}</span>
              </div>
              <h2 className="mt-4 text-lg font-extrabold">{vehicle.make} {vehicle.model}</h2>
              <p className="mt-1 text-sm text-[#64766f]">{vehicle.plate_number}</p>
              <p className="mt-2 text-xs text-[#82918a]">{t.permit}: {vehicle.permit_reference || "—"}</p>
              {vehicle.verification_status === "approved" ? <>
                <p className={`mt-4 text-sm font-bold ${vehicle.is_available ? "text-[#087b67]" : "text-[#64766f]"}`}>{vehicle.is_available ? t.available : t.unavailable}</p>
                <button type="button" disabled={saving === vehicle.id} onClick={() => void toggleAvailability(vehicle)} className="mt-3 rounded-xl bg-[#087b67] px-4 py-3 text-sm font-extrabold text-white transition hover:bg-[#066653] disabled:opacity-60">{saving === vehicle.id ? t.saving : vehicle.is_available ? t.disable : t.enable}</button>
              </> : <p className="mt-4 text-sm text-[#80551b]">{t.pending === statusLabel(vehicle.verification_status) ? t.pending : statusLabel(vehicle.verification_status)}</p>}
            </article>)}
          </div>}
          <div className="mt-8 flex flex-wrap items-center gap-5">
            <a href="/" className="text-sm font-bold text-[#087b67] hover:underline">← {t.back}</a>
            <a href="/trips" className="text-sm font-bold text-[#087b67] hover:underline">{language === "ru" ? "Мои поездки" : language === "fr" ? "Mes trajets" : language === "en" ? "My rides" : "Mis viajes"}</a>
          </div>
        </section>
      </div>
    </main>
  );
}
