"use client";

import Link from "next/link";

import { useCallback, useEffect, useState } from "react";

type Trip = {
  id: string;
  service_type: "taxi" | "vtc";
  pickup_address: string;
  destination_address: string;
  status: string;
  requested_at: string;
  driver_latitude: number | null;
  driver_longitude: number | null;
  driver_location_updated_at: string | null;
  final_fare_cents: number | null;
  payment_status?: string | null;
};

const words = {
  es: { title: "Mis viajes", subtitle: "Consulta tus solicitudes y su estado.", back: "Volver", refresh: "Actualizar", loading: "Cargando viajes…", empty: "Todavía no tienes viajes solicitados.", login: "Inicia sesión para consultar tus viajes.", error: "No se pudieron cargar los viajes. Comprueba tu conexión e inténtalo de nuevo.", requested: "Buscando conductor", cancel: "Cancelar solicitud", cancelling: "Cancelando…", cancelError: "No se pudo cancelar. El conductor puede haber aceptado ya.", cancelFee: "Si el conductor ya aceptó, se cobrarán 5 € por cancelación.", feeCharged: "Viaje cancelado. Se han cobrado 5 € de gastos de cancelación.", accepted: "Viaje aceptado", driver_arriving: "Conductor en camino", in_progress: "En curso", completed: "Completado", cancelled: "Cancelado", taxi: "Taxi", vtc: "VTC", driverLocation: "Ubicación del conductor", openMap: "Ver en el mapa", gpsPending: "Esperando la ubicación GPS del conductor…", fare: "Importe final", pay: "Pagar viaje", paying: "Abriendo pago…", paid: "Pagado", paymentError: "No se pudo iniciar el pago. Inténtalo de nuevo." },
  en: { title: "My rides", subtitle: "View your ride requests and their status.", back: "Back", refresh: "Refresh", loading: "Loading rides…", empty: "You haven't requested any rides yet.", login: "Sign in to view your rides.", error: "Could not load rides. Check your connection and try again.", requested: "Finding a driver", cancel: "Cancel request", cancelling: "Cancelling…", cancelError: "Could not cancel. The driver may have accepted already.", cancelFee: "If the driver has accepted, a €5 cancellation fee will be charged.", feeCharged: "Ride cancelled. The €5 cancellation fee has been charged.", accepted: "Ride accepted", driver_arriving: "Driver on the way", in_progress: "In progress", completed: "Completed", cancelled: "Cancelled", taxi: "Taxi", vtc: "VTC", driverLocation: "Driver location", openMap: "View on map", gpsPending: "Waiting for the driver GPS location…", fare: "Final fare", pay: "Pay for ride", paying: "Opening payment…", paid: "Paid", paymentError: "Could not start payment. Please try again." },
  ru: { title: "Мои поездки", subtitle: "Здесь отображаются ваши заявки и их статус.", back: "На главную", refresh: "Обновить", loading: "Загружаем поездки…", empty: "У вас пока нет заказанных поездок.", login: "Войдите, чтобы посмотреть свои поездки.", error: "Не удалось загрузить поездки. Проверьте соединение и попробуйте ещё раз.", requested: "Ищем водителя", cancel: "Отменить заказ", cancelling: "Отменяем…", cancelError: "Не удалось отменить. Возможно, водитель уже принял заказ.", cancelFee: "Если водитель уже принял заказ, при отмене спишется 5 €.", feeCharged: "Заказ отменён. Списано 5 € за отмену.", accepted: "Поездка принята", driver_arriving: "Водитель едет к вам", in_progress: "В пути", completed: "Завершена", cancelled: "Отменена", taxi: "Такси", vtc: "VTC", driverLocation: "Местоположение водителя", openMap: "Открыть карту", gpsPending: "Ожидаем GPS-координаты водителя…", fare: "Итоговая стоимость", pay: "Оплатить поездку", paying: "Открываем оплату…", paid: "Оплачено", paymentError: "Не удалось начать оплату. Попробуйте ещё раз." },
  fr: { title: "Mes trajets", subtitle: "Consultez vos demandes et leur statut.", back: "Retour", refresh: "Actualiser", loading: "Chargement…", empty: "Vous n'avez pas encore demandé de trajet.", login: "Connectez-vous pour consulter vos trajets.", error: "Impossible de charger les trajets. Vérifiez votre connexion et réessayez.", requested: "Recherche d'un chauffeur", cancel: "Annuler la demande", cancelling: "Annulation…", cancelError: "Impossible d’annuler. Le chauffeur a peut-être déjà accepté.", cancelFee: "Si le chauffeur a accepté, des frais d’annulation de 5 € seront facturés.", feeCharged: "Trajet annulé. Les frais d’annulation de 5 € ont été facturés.", accepted: "Trajet accepté", driver_arriving: "Chauffeur en route", in_progress: "En cours", completed: "Terminé", cancelled: "Annulé", taxi: "Taxi", vtc: "VTC", driverLocation: "Position du chauffeur", openMap: "Voir sur la carte", gpsPending: "En attente de la position GPS du chauffeur…", fare: "Montant final", pay: "Payer le trajet", paying: "Ouverture du paiement…", paid: "Payé", paymentError: "Impossible de démarrer le paiement. Réessayez." },
} as const;

type Language = keyof typeof words;

export default function TripsPage() {
  const [language, setLanguage] = useState<Language>("es");
  const [trips, setTrips] = useState<Trip[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [paymentBusy, setPaymentBusy] = useState<string | null>(null);
  const [cancelBusy, setCancelBusy] = useState<string | null>(null);
  const t = words[language];

  const loadTrips = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);
    setMessage("");
    try {
      const raw = localStorage.getItem("taxiya_session");
      if (!raw) { setMessage(t.login); setTrips([]); return; }
      const session = JSON.parse(raw) as { access_token?: string; user_id?: string };
      if (!session.access_token || !session.user_id) { setMessage(t.login); setTrips([]); return; }
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
      const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!url || !key) throw new Error(t.error);
      const query = new URLSearchParams({
        select: "id,service_type,pickup_address,destination_address,status,requested_at,driver_latitude,driver_longitude,driver_location_updated_at,final_fare_cents",
        passenger_id: "eq." + session.user_id,
        order: "requested_at.desc",
        limit: "50",
      });
      const response = await fetch(url + "/rest/v1/trips?" + query.toString(), {
        headers: { apikey: key, Authorization: "Bearer " + session.access_token },
        cache: "no-store",
      });
      if (!response.ok) throw new Error(t.error);
      const loadedTrips = await response.json() as Trip[];
      if (loadedTrips.length > 0) {
        const paymentQuery = new URLSearchParams({
          select: "trip_id,payment_status",
          passenger_id: "eq." + session.user_id,
          trip_id: "in.(" + loadedTrips.map((trip) => trip.id).join(",") + ")",
        });
        const paymentResponse = await fetch(url + "/rest/v1/trip_payments?" + paymentQuery.toString(), {
          headers: { apikey: key, Authorization: "Bearer " + session.access_token },
          cache: "no-store",
        });
        if (!paymentResponse.ok) throw new Error(t.error);
        const payments = await paymentResponse.json() as Array<{ trip_id: string; payment_status: string }>;
        const paymentByTrip = new Map(payments.map((payment) => [payment.trip_id, payment.payment_status]));
        setTrips(loadedTrips.map((trip) => ({ ...trip, payment_status: paymentByTrip.get(trip.id) || null })));
      } else {
        setTrips([]);
      }
    } catch {
      setMessage(t.error);
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [t]);

  useEffect(() => { void Promise.resolve().then(() => loadTrips()); }, [loadTrips]);


  async function cancelTrip(trip: Trip) {
    const raw = localStorage.getItem("taxiya_session");
    if (!raw) { setMessage(t.login); return; }
    let accessToken = "";
    try { accessToken = (JSON.parse(raw) as { access_token?: string }).access_token || ""; } catch { /* invalid local session */ }
    if (!accessToken) { setMessage(t.login); return; }
    setCancelBusy(trip.id);
    setMessage("");
    try {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
      const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!url || !key) throw new Error(t.cancelError);
      const response = await fetch("/api/trips/cancel", {
        method: "POST",
        headers: { Authorization: "Bearer " + accessToken, "Content-Type": "application/json" },
        body: JSON.stringify({ trip_id: trip.id }),
      });
      const result = await response.json() as { cancelled?: boolean; fee_charged?: boolean; error?: string };
      if (!response.ok || !result.cancelled) throw new Error(result.error || t.cancelError);
      await loadTrips(false);
      if (result.fee_charged) setMessage(t.feeCharged);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t.cancelError);
    } finally {
      setCancelBusy(null);
    }
  }

  async function payTrip(trip: Trip) {
    const raw = localStorage.getItem("taxiya_session");
    if (!raw) { setMessage(t.login); return; }
    let accessToken = "";
    try { accessToken = (JSON.parse(raw) as { access_token?: string }).access_token || ""; } catch { /* invalid local session */ }
    if (!accessToken) { setMessage(t.login); return; }
    setPaymentBusy(trip.id);
    setMessage("");
    try {
      const response = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + accessToken },
        body: JSON.stringify({ trip_id: trip.id }),
      });
      const result = await response.json() as { url?: string; error?: string };
      if (!response.ok || !result.url) throw new Error(result.error || t.paymentError);
      window.location.assign(result.url);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t.paymentError);
      setPaymentBusy(null);
    }
  }

  useEffect(() => {
    const hasActiveTrip = trips.some((trip) => ["requested", "accepted", "driver_arriving", "in_progress"].includes(trip.status) || (trip.status === "completed" && trip.payment_status !== "paid"));
    if (!hasActiveTrip) return;
    const timer = window.setInterval(() => { void loadTrips(false); }, 5000);
    return () => window.clearInterval(timer);
  }, [trips, loadTrips]);

  return (
    <main className="min-h-screen bg-[#FFFBF2] px-5 py-8 text-[#28191A] sm:py-14">
      <div className="mx-auto max-w-3xl">
        <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <Link href="/" className="text-lg font-black tracking-[0.17em] text-[#AA151B]">TAXIYA.ES</Link>
          <div className="flex items-center gap-1 rounded-full border border-[#E8D9D4] bg-white p-1">
            {(["es", "en", "ru", "fr"] as const).map((code) => <button key={code} type="button" onClick={() => setLanguage(code)} className={`rounded-full px-3 py-2 text-xs font-extrabold uppercase ${language === code ? "bg-[#AA151B] text-white" : "text-[#64766f]"}`}>{code}</button>)}
          </div>
        </header>
        <section className="rounded-[2rem] border border-[#F2E7E3] bg-white p-6 shadow-[0_24px_70px_-35px_rgba(13,54,46,0.28)] sm:p-9">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div><h1 className="text-3xl font-black tracking-tight">{t.title}</h1><p className="mt-2 text-sm text-[#64766f]">{t.subtitle}</p></div>
            <button type="button" onClick={() => void loadTrips()} disabled={loading} className="rounded-xl border border-[#E8D9D4] px-4 py-2.5 text-sm font-bold text-[#AA151B] disabled:opacity-50">{t.refresh}</button>
          </div>
          {loading && <p className="mt-8 text-sm text-[#64766f]">{t.loading}</p>}
          {!loading && message && <p role="status" className="mt-8 rounded-xl bg-[#fff4e5] p-4 text-sm leading-6 text-[#80551b]">{message}</p>}
          {!loading && !message && trips.length === 0 && <p className="mt-8 rounded-xl bg-[#FFF9E6] p-5 text-sm text-[#64766f]">{t.empty}</p>}
          {!loading && !message && trips.length > 0 && <div className="mt-7 space-y-4">
            {trips.map((trip) => <article key={trip.id} className="rounded-2xl border border-[#F2E7E3] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="rounded-full bg-[#FFF4C2] px-3 py-1 text-xs font-extrabold uppercase text-[#AA151B]">{trip.service_type === "taxi" ? t.taxi : t.vtc}</span>
                <span className="text-xs font-bold text-[#64766f]">{t[trip.status as keyof typeof t] || trip.status}</span>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div><p className="text-xs font-bold uppercase tracking-wide text-[#8B7774]">{language === "ru" ? "Откуда" : language === "fr" ? "Départ" : language === "en" ? "Pickup" : "Recogida"}</p><p className="mt-1 text-sm font-semibold">{trip.pickup_address}</p></div>
                <div><p className="text-xs font-bold uppercase tracking-wide text-[#8B7774]">{language === "ru" ? "Куда" : language === "fr" ? "Destination" : language === "en" ? "Destination" : "Destino"}</p><p className="mt-1 text-sm font-semibold">{trip.destination_address}</p></div>
              </div>
              <p className="mt-4 text-xs text-[#8B7774]">{new Date(trip.requested_at).toLocaleString(language === "ru" ? "ru-RU" : language === "fr" ? "fr-FR" : language === "en" ? "en-GB" : "es-ES")}</p>
              {["requested", "accepted", "driver_arriving"].includes(trip.status) && <div className="mt-4"><p className="mb-2 text-xs leading-5 text-[#80551b]">{t.cancelFee}</p><div className="flex justify-end"><button type="button" disabled={cancelBusy === trip.id} onClick={() => void cancelTrip(trip)} className="rounded-xl border border-[#E8D9D4] px-4 py-2.5 text-sm font-bold text-[#AA151B] disabled:opacity-50">{cancelBusy === trip.id ? t.cancelling : t.cancel}</button></div></div>}
              {trip.status === "completed" && trip.final_fare_cents !== null && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#FFF9E6] p-4">
                <div><p className="text-xs font-bold uppercase text-[#8B7774]">{t.fare}</p><p className="mt-1 text-lg font-black">{(trip.final_fare_cents / 100).toLocaleString(language === "ru" ? "ru-RU" : language === "fr" ? "fr-FR" : language === "en" ? "en-GB" : "es-ES", { style: "currency", currency: "EUR" })}</p></div>
                {trip.payment_status === "paid"
                  ? <span className="text-sm font-extrabold text-[#AA151B]">{t.paid}</span>
                  : <button type="button" disabled={paymentBusy === trip.id} onClick={() => void payTrip(trip)} className="rounded-xl bg-[#AA151B] px-4 py-3 text-sm font-extrabold text-white disabled:opacity-60">{paymentBusy === trip.id ? t.paying : t.pay}</button>}
              </div>}
              {["accepted", "driver_arriving", "in_progress"].includes(trip.status) && <div className="mt-4 rounded-xl bg-[#FFF9E6] p-4">
                <p className="text-xs font-extrabold uppercase tracking-wide text-[#870F16]">{t.driverLocation}</p>
                {trip.driver_latitude !== null && trip.driver_longitude !== null ? <>
                  <iframe
                    title={t.driverLocation}
                    className="mt-3 h-64 w-full rounded-xl border-0"
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                    src={"https://www.openstreetmap.org/export/embed.html?bbox=" + (trip.driver_longitude - 0.012).toFixed(6) + "%2C" + (trip.driver_latitude - 0.008).toFixed(6) + "%2C" + (trip.driver_longitude + 0.012).toFixed(6) + "%2C" + (trip.driver_latitude + 0.008).toFixed(6) + "&layer=mapnik&marker=" + trip.driver_latitude + "%2C" + trip.driver_longitude}
                  />
                  <a className="mt-2 inline-flex text-sm font-bold text-[#AA151B] underline" href={"https://www.openstreetmap.org/?mlat=" + trip.driver_latitude + "&mlon=" + trip.driver_longitude + "#map=16/" + trip.driver_latitude + "/" + trip.driver_longitude} target="_blank" rel="noreferrer">{t.openMap} ↗</a>
                  {trip.driver_location_updated_at && <p className="mt-1 text-xs text-[#8B7774]">{new Date(trip.driver_location_updated_at).toLocaleTimeString(language === "ru" ? "ru-RU" : language === "fr" ? "fr-FR" : language === "en" ? "en-GB" : "es-ES")}</p>}
                </> : <p className="mt-2 text-sm text-[#64766f]">{t.gpsPending}</p>}
              </div>}
            </article>)}
          </div>}
          <Link href="/" className="mt-8 inline-block text-sm font-bold text-[#AA151B] hover:underline">← {t.back}</Link>
        </section>
      </div>
    </main>
  );
}
