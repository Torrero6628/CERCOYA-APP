"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Vehicle = {
  id: string;
  service_type: "taxi" | "vtc";
  make: string;
  model: string;
  plate_number: string;
  permit_reference: string | null;
  verification_status: "pending" | "approved" | "rejected" | "suspended";
  is_available: boolean;
  is_online: boolean;
  service_province: string | null;
};
type Trip = {
  id: string;
  service_type: "taxi" | "vtc";
  pickup_address: string;
  destination_address: string;
  status: "accepted" | "driver_arriving" | "in_progress";
  requested_at: string;
};
type OpenTrip = { offer_id: string; id: string; vehicle_id: string; expires_at: string; service_type: "taxi" | "vtc"; pickup_address: string; destination_address: string; pickup_province: string | null; requested_at: string; };

const words = {
  es: { title: "Panel del conductor", subtitle: "Gestiona tu vehículo y tus viajes.", login: "Inicia sesión para acceder al panel del conductor.", loading: "Cargando tus datos…", empty: "No hay vehículos asociados a esta cuenta. Registra tu vehículo primero.", error: "No se pudieron cargar los datos.", refresh: "Actualizar", available: "Disponible para recibir viajes", unavailable: "No disponible", pending: "Pendiente de verificación", approved: "Verificado", rejected: "Verificación rechazada", suspended: "Suspendido", enable: "Activar disponibilidad", disable: "Dejar de recibir viajes", saving: "Guardando…", saved: "Disponibilidad actualizada.", saveError: "No se pudo cambiar la disponibilidad.", permit: "Permiso", back: "Volver al inicio", taxi: "Taxi", vtc: "VTC", register: "Registrar vehículo", trips: "Viajes asignados", openRequests: "Solicitudes disponibles", noOpenRequests: "No hay solicitudes compatibles en este momento.", accept: "Aceptar viaje", decline: "Rechazar", offerExpires: "Responder antes de", accepting: "Aceptando…", acceptedRequest: "Viaje asignado correctamente.", acceptError: "No se pudo aceptar la solicitud.", noTrips: "No tienes viajes activos.", from: "Recogida", to: "Destino", accepted: "Viaje aceptado", driver_arriving: "En camino al pasajero", in_progress: "Viaje en curso", go: "Ir al pasajero", start: "Iniciar viaje", complete: "Completar viaje", farePrompt: "Introduce el importe final acordado en euros:", tripSaved: "Estado del viaje actualizado.", tripError: "No se pudo actualizar el viaje.", payouts: "Configurar cobros", payoutsText: "Conecta tu cuenta bancaria de forma segura para recibir tus pagos.", payoutReady: "Cuenta de cobros activa.", payoutPending: "Completa la configuración de Stripe para recibir pagos.", payoutsBusy: "Abriendo Stripe…", payoutsError: "No se pudo iniciar la configuración de cobros.", gpsActive: "GPS activo: compartiendo tu ubicación para recibir solicitudes.", gpsWaiting: "El GPS se activa al aceptar un viaje.", gpsDenied: "Permite la ubicación en el teléfono para compartir tu posición.", gpsSyncError: "No se pudo enviar la ubicación. Comprueba tu conexión y los permisos GPS." },
  en: { title: "Driver dashboard", subtitle: "Manage your vehicle and trips.", login: "Sign in to access the driver dashboard.", loading: "Loading your information…", empty: "No vehicles are linked to this account. Register a vehicle first.", error: "Could not load your information.", refresh: "Refresh", available: "Available for ride requests", unavailable: "Unavailable", pending: "Verification pending", approved: "Verified", rejected: "Verification rejected", suspended: "Suspended", enable: "Go available", disable: "Stop receiving rides", saving: "Saving…", saved: "Availability updated.", saveError: "Could not change availability.", permit: "Permit", back: "Back to home", taxi: "Taxi", vtc: "VTC", register: "Register vehicle", trips: "Assigned trips", openRequests: "Available requests", noOpenRequests: "There are no matching requests right now.", accept: "Accept ride", decline: "Decline", offerExpires: "Respond before", accepting: "Accepting…", acceptedRequest: "Ride assigned successfully.", acceptError: "Could not accept this request.", noTrips: "You have no active trips.", from: "Pickup", to: "Destination", accepted: "Ride accepted", driver_arriving: "On the way to passenger", in_progress: "Ride in progress", go: "Head to passenger", start: "Start ride", complete: "Complete ride", farePrompt: "Enter the agreed final fare in euros:", tripSaved: "Trip status updated.", tripError: "Could not update the trip.", payouts: "Set up payouts", payoutsText: "Securely connect your bank account to receive payouts.", payoutReady: "Payout account is active.", payoutPending: "Complete Stripe setup to receive payouts.", payoutsBusy: "Opening Stripe…", payoutsError: "Could not start payout setup.", gpsActive: "GPS active: sharing your location to receive ride requests.", gpsWaiting: "GPS starts when you accept a ride.", gpsDenied: "Allow location access on your phone to share your position.", gpsSyncError: "Could not send your location. Check your connection and GPS permissions." },
  ru: { title: "Кабинет водителя", subtitle: "Управление автомобилем и заказами.", login: "Войдите в аккаунт, чтобы открыть кабинет водителя.", loading: "Загружаем ваши данные…", empty: "К этому аккаунту пока не привязаны автомобили. Сначала зарегистрируйте автомобиль.", error: "Не удалось загрузить данные.", refresh: "Обновить", available: "Доступен для заказов", unavailable: "Не доступен", pending: "Ожидает проверки", approved: "Проверен", rejected: "Проверка отклонена", suspended: "Приостановлен", enable: "Выйти на линию", disable: "Приостановить приём заказов", saving: "Сохраняем…", saved: "Доступность обновлена.", saveError: "Не удалось изменить доступность.", permit: "Разрешение", back: "На главную", taxi: "Такси", vtc: "VTC", register: "Зарегистрировать автомобиль", trips: "Назначенные поездки", openRequests: "Доступные заказы", noOpenRequests: "Подходящих заказов сейчас нет.", accept: "Принять заказ", decline: "Отказаться", offerExpires: "Ответить до", accepting: "Принимаем…", acceptedRequest: "Заказ успешно назначен вам.", acceptError: "Не удалось принять заказ.", noTrips: "Активных поездок пока нет.", from: "Откуда", to: "Куда", accepted: "Заказ принят", driver_arriving: "Еду к пассажиру", in_progress: "Поездка началась", go: "Еду к пассажиру", start: "Начать поездку", complete: "Завершить поездку", farePrompt: "Введи согласованную итоговую стоимость в евро:", tripSaved: "Статус поездки обновлён.", tripError: "Не удалось обновить поездку.", payouts: "Настроить выплаты", payoutsText: "Безопасно подключите банковский счёт для получения выплат.", payoutReady: "Приём выплат настроен.", payoutPending: "Завершите настройку Stripe, чтобы получать выплаты.", payoutsBusy: "Открываем Stripe…", payoutsError: "Не удалось начать настройку выплат.", gpsActive: "GPS включён: передаём местоположение, чтобы получать заказы.", gpsWaiting: "GPS включится после принятия заказа.", gpsDenied: "Разреши доступ к геолокации телефона, чтобы передавать местоположение.", gpsSyncError: "Не удалось передать координаты. Проверь интернет и доступ к GPS." },
  fr: { title: "Espace chauffeur", subtitle: "Gérez votre véhicule et vos trajets.", login: "Connectez-vous pour accéder à votre espace chauffeur.", loading: "Chargement…", empty: "Aucun véhicule n'est associé à ce compte. Enregistrez d'abord un véhicule.", error: "Impossible de charger vos informations.", refresh: "Actualiser", available: "Disponible pour les demandes", unavailable: "Indisponible", pending: "Vérification en attente", approved: "Vérifié", rejected: "Vérification refusée", suspended: "Suspendu", enable: "Activer la disponibilité", disable: "Ne plus recevoir de trajets", saving: "Enregistrement…", saved: "Disponibilité mise à jour.", saveError: "Impossible de modifier la disponibilité.", permit: "Autorisation", back: "Accueil", taxi: "Taxi", vtc: "VTC", register: "Enregistrer un véhicule", trips: "Trajets attribués", openRequests: "Demandes disponibles", noOpenRequests: "Aucune demande compatible pour le moment.", accept: "Accepter le trajet", decline: "Refuser", offerExpires: "Répondre avant", accepting: "Acceptation…", acceptedRequest: "Trajet attribué avec succès.", acceptError: "Impossible d’accepter cette demande.", noTrips: "Aucun trajet actif.", from: "Départ", to: "Destination", accepted: "Trajet accepté", driver_arriving: "En route vers le passager", in_progress: "Trajet en cours", go: "Aller au passager", start: "Démarrer le trajet", complete: "Terminer le trajet", farePrompt: "Saisissez le montant final convenu en euros :", tripSaved: "Statut du trajet mis à jour.", tripError: "Impossible de mettre à jour le trajet.", payouts: "Configurer les versements", payoutsText: "Connectez votre compte bancaire en toute sécurité pour recevoir vos versements.", payoutReady: "Le compte de versement est actif.", payoutPending: "Terminez la configuration Stripe pour recevoir les versements.", payoutsBusy: "Ouverture de Stripe…", payoutsError: "Impossible de démarrer la configuration des versements.", gpsActive: "GPS actif : votre position est partagée pour recevoir des demandes.", gpsWaiting: "Le GPS démarre après acceptation d’un trajet.", gpsDenied: "Autorisez la localisation sur votre téléphone pour partager votre position.", gpsSyncError: "Position non transmise. Vérifiez la connexion et les autorisations GPS." },
} as const;
type Language = keyof typeof words;

export default function DriverPage() {
  const [language, setLanguage] = useState<Language>("es");
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [openTrips, setOpenTrips] = useState<OpenTrip[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [payoutBusy, setPayoutBusy] = useState(false);
  const [payoutReady, setPayoutReady] = useState(false);
  const [payoutStatusChecked, setPayoutStatusChecked] = useState(false);
  const [payoutMessage, setPayoutMessage] = useState("");
  const [gpsMessage, setGpsMessage] = useState("");
  const lastGpsSentAt = useRef(0);
  const lastVehicleGpsSentAt = useRef(0);
  const seenOpenTripIds = useRef<Set<string> | null>(null);
  const t = words[language];

  const loadData = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);
    setMessage("");
    try {
      const raw = localStorage.getItem("taxiya_session");
      if (!raw) { setMessage(t.login); setVehicles([]); setTrips([]); setOpenTrips([]); return; }
      const session = JSON.parse(raw) as { access_token?: string; user_id?: string };
      if (!session.access_token || !session.user_id) { setMessage(t.login); setVehicles([]); setTrips([]); setOpenTrips([]); return; }
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
      const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!url || !key) throw new Error(t.error);
      const headers = { apikey: key, Authorization: "Bearer " + session.access_token };
      const [vehicleResponse, tripResponse, openTripResponse] = await Promise.all([
        fetch(url + "/rest/v1/vehicles?select=id,service_type,make,model,plate_number,permit_reference,verification_status,is_available,is_online,service_province&order=created_at.desc", { headers, cache: "no-store" }),
        fetch(url + "/rest/v1/trips?select=id,service_type,pickup_address,destination_address,status,requested_at&assigned_driver_id=eq." + encodeURIComponent(session.user_id) + "&status=in.(accepted,driver_arriving,in_progress)&order=requested_at.asc", { headers, cache: "no-store" }),
        fetch(url + "/rest/v1/rpc/get_my_trip_offers", { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: "{}", cache: "no-store" }),
      ]);
      if (!vehicleResponse.ok || !tripResponse.ok || !openTripResponse.ok) throw new Error(t.error);
      setVehicles(await vehicleResponse.json() as Vehicle[]);
      setTrips(await tripResponse.json() as Trip[]);
      setOpenTrips(await openTripResponse.json() as OpenTrip[]);
    } catch { setMessage(t.error); }
    finally { if (showLoading) setLoading(false); }
  }, [t]);

  useEffect(() => { void loadData(); }, [loadData]);

  useEffect(() => {
    let active = true;
    async function checkPayoutStatus() {
      const raw = localStorage.getItem("taxiya_session");
      if (!raw) { if (active) setPayoutStatusChecked(true); return; }
      let accessToken = "";
      try { accessToken = (JSON.parse(raw) as { access_token?: string }).access_token || ""; } catch { /* invalid local session */ }
      if (!accessToken) { if (active) setPayoutStatusChecked(true); return; }
      try {
        const response = await fetch("/api/stripe/connect/status", { headers: { Authorization: "Bearer " + accessToken }, cache: "no-store" });
        const result = response.ok ? await response.json() as { payouts_enabled?: boolean; transfers_active?: boolean } : null;
        if (active) setPayoutReady(result?.payouts_enabled === true && result?.transfers_active === true);
      } catch { if (active) setPayoutReady(false); }
      finally { if (active) setPayoutStatusChecked(true); }
    }
    void checkPayoutStatus();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => { void loadData(false); }, 4000);
    return () => window.clearInterval(timer);
  }, [loadData]);

  useEffect(() => {
    const onlineVehicles = vehicles.filter((vehicle) => vehicle.verification_status === "approved" && vehicle.is_online);
    if (onlineVehicles.length === 0 || !navigator.geolocation) return;
    const watchId = navigator.geolocation.watchPosition(async (position) => {
      const now = Date.now();
      if (now - lastVehicleGpsSentAt.current < 15000) return;
      const raw = localStorage.getItem("taxiya_session");
      if (!raw) return;
      let accessToken = "";
      try { accessToken = (JSON.parse(raw) as { access_token?: string }).access_token || ""; } catch { return; }
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
      const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!accessToken || !url || !key) return;
      lastVehicleGpsSentAt.current = now;
      const locationResults = await Promise.all(onlineVehicles.map(async (vehicle) => {
        try {
          const response = await fetch(url + "/rest/v1/rpc/update_my_vehicle_location", {
            method: "POST",
            headers: { "Content-Type": "application/json", apikey: key, Authorization: "Bearer " + accessToken },
            body: JSON.stringify({ p_vehicle_id: vehicle.id, p_latitude: position.coords.latitude, p_longitude: position.coords.longitude }),
          });
          if (!response.ok) return false;
          return await response.json().catch(() => false) === true;
        } catch { return false; }
      }));
      setGpsMessage(locationResults.every(Boolean) ? t.gpsActive : t.gpsSyncError);
    }, () => setGpsMessage(t.gpsDenied), { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 });
    return () => navigator.geolocation.clearWatch(watchId);
  }, [vehicles, t]);

  useEffect(() => {
    const activeTrip = trips[0];
    if (!activeTrip) {
      setGpsMessage(t.gpsWaiting);
      return;
    }
    if (!navigator.geolocation) {
      setGpsMessage(t.gpsDenied);
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      async (position) => {
        const now = Date.now();
        if (now - lastGpsSentAt.current < 15000) return;
        const raw = localStorage.getItem("taxiya_session");
        if (!raw) return;
        let accessToken = "";
        try { accessToken = (JSON.parse(raw) as { access_token?: string }).access_token || ""; } catch { return; }
        const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
        const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
        if (!accessToken || !url || !key) return;
        lastGpsSentAt.current = now;
        try {
          const response = await fetch(url + "/rest/v1/rpc/update_driver_trip_location", {
            method: "POST",
            headers: { "Content-Type": "application/json", apikey: key, Authorization: "Bearer " + accessToken },
            body: JSON.stringify({
              p_trip_id: activeTrip.id,
              p_latitude: position.coords.latitude,
              p_longitude: position.coords.longitude,
            }),
          });
          const updated = response.ok ? await response.json().catch(() => false) : false;
          if (updated === true) setGpsMessage(t.gpsActive);
          else setGpsMessage(t.gpsDenied);
        } catch {
          setGpsMessage(t.gpsDenied);
        }
      },
      () => setGpsMessage(t.gpsDenied),
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 },
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [trips[0]?.id, t]);

  useEffect(() => {
    const currentIds = new Set(openTrips.map((trip) => trip.id));
    if (seenOpenTripIds.current === null) {
      seenOpenTripIds.current = currentIds;
      return;
    }
    const newlyOffered = openTrips.filter((trip) => !seenOpenTripIds.current?.has(trip.id));
    seenOpenTripIds.current = currentIds;
    const online = vehicles.some((vehicle) => vehicle.verification_status === "approved" && vehicle.is_online && vehicle.is_available);
    if (!online || !("Notification" in window) || Notification.permission !== "granted") return;
    for (const trip of newlyOffered) {
      new Notification("TAXIYA · " + t.openRequests, {
        body: trip.pickup_address + " → " + trip.destination_address,
        tag: "taxiya-trip-" + trip.id,
      });
    }
  }, [openTrips, vehicles, t]);

  async function toggleAvailability(vehicle: Vehicle) {
    if (!vehicle.is_online && "Notification" in window && Notification.permission === "default") {
      void Notification.requestPermission();
    }
    const raw = localStorage.getItem("taxiya_session");
    if (!raw) { setMessage(t.login); return; }
    const session = JSON.parse(raw) as { access_token?: string };
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!session.access_token || !url || !key) { setMessage(t.error); return; }
    setSaving(vehicle.id); setMessage("");
    try {
      const response = await fetch(url + "/rest/v1/rpc/set_vehicle_availability", {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: key, Authorization: "Bearer " + session.access_token },
        body: JSON.stringify({ p_vehicle_id: vehicle.id, p_is_available: !vehicle.is_online }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || result !== true) throw new Error(t.saveError);
      await loadData(); setMessage(t.saved);
    } catch (error) { setMessage(error instanceof Error ? error.message : t.saveError); }
    finally { setSaving(null); }
  }

  async function acceptTrip(trip: OpenTrip) {
    const raw = localStorage.getItem("taxiya_session");
    if (!raw) { setMessage(t.login); return; }
    const session = JSON.parse(raw) as { access_token?: string };
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!session.access_token || !url || !key) { setMessage(t.error); return; }
    setSaving(trip.id); setMessage("");
    try {
      const response = await fetch(url + "/rest/v1/rpc/accept_trip_request", {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: key, Authorization: "Bearer " + session.access_token },
        body: JSON.stringify({ p_trip_id: trip.id, p_vehicle_id: trip.vehicle_id }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || result !== true) throw new Error(t.acceptError);
      await loadData(); setMessage(t.acceptedRequest);
    } catch (error) { setMessage(error instanceof Error ? error.message : t.acceptError); }
    finally { setSaving(null); }
  }

  async function declineTrip(trip: OpenTrip) {
    const raw = localStorage.getItem("taxiya_session");
    if (!raw) { setMessage(t.login); return; }
    const session = JSON.parse(raw) as { access_token?: string };
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!session.access_token || !url || !key) { setMessage(t.error); return; }
    setSaving(trip.id); setMessage("");
    try {
      const response = await fetch(url + "/rest/v1/rpc/decline_trip_offer", {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: key, Authorization: "Bearer " + session.access_token },
        body: JSON.stringify({ p_offer_id: trip.offer_id }),
      });
      const result = response.ok ? await response.json().catch(() => false) : false;
      if (!response.ok || result !== true) throw new Error(t.acceptError);
      await loadData();
    } catch (error) { setMessage(error instanceof Error ? error.message : t.acceptError); }
    finally { setSaving(null); }
  }

  async function advanceTrip(trip: Trip) {
    const next = trip.status === "accepted" ? "driver_arriving" : trip.status === "driver_arriving" ? "in_progress" : "completed";
    let finalFareCents: number | null = null;
    if (next === "completed") {
      const enteredFare = window.prompt(t.farePrompt);
      if (enteredFare === null) return;
      const parsedFare = Number(enteredFare.trim().replace(",", "."));
      if (!Number.isFinite(parsedFare) || parsedFare <= 0 || parsedFare > 100000) {
        setMessage(t.tripError);
        return;
      }
      finalFareCents = Math.round(parsedFare * 100);
    }
    const raw = localStorage.getItem("taxiya_session");
    if (!raw) { setMessage(t.login); return; }
    const session = JSON.parse(raw) as { access_token?: string };
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!session.access_token || !url || !key) { setMessage(t.error); return; }
    setSaving(trip.id); setMessage("");
    try {
      const rpcName = next === "completed" ? "complete_driver_trip_with_fare" : "update_driver_trip_status";
      const rpcBody = next === "completed"
        ? { p_trip_id: trip.id, p_final_fare_cents: finalFareCents }
        : { p_trip_id: trip.id, p_new_status: next };
      const response = await fetch(url + "/rest/v1/rpc/" + rpcName, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: key, Authorization: "Bearer " + session.access_token },
        body: JSON.stringify(rpcBody),
      });
      const result = response.ok ? await response.json().catch(() => null) : null;
      const expectedResult = next === "completed" ? true : next;
      if (!response.ok || result !== expectedResult) throw new Error(t.tripError);
      await loadData(); setMessage(t.tripSaved);
    } catch (error) { setMessage(error instanceof Error ? error.message : t.tripError); }
    finally { setSaving(null); }
  }

  async function setupPayouts() {
    const raw = localStorage.getItem("taxiya_session");
    if (!raw) { setPayoutMessage(t.login); return; }
    let accessToken = "";
    try { accessToken = (JSON.parse(raw) as { access_token?: string }).access_token || ""; } catch { /* invalid local session */ }
    if (!accessToken) { setPayoutMessage(t.login); return; }
    setPayoutBusy(true);
    setPayoutMessage("");
    try {
      const response = await fetch("/api/stripe/connect", {
        method: "POST",
        headers: { Authorization: "Bearer " + accessToken },
      });
      const result = await response.json() as { url?: string; error?: string };
      if (!response.ok || !result.url) throw new Error(result.error || t.payoutsError);
      window.location.assign(result.url);
    } catch (error) {
      setPayoutMessage(error instanceof Error ? error.message : t.payoutsError);
    } finally {
      setPayoutBusy(false);
    }
  }

  const statusLabel = (status: Vehicle["verification_status"]) => status === "pending" ? t.pending : status === "approved" ? t.approved : status === "rejected" ? t.rejected : t.suspended;
  const tripStatus = (status: Trip["status"]) => t[status];

  return (
    <main className="min-h-screen bg-[#FFFBF2] px-5 py-8 text-[#28191A] sm:py-14">
      <div className="mx-auto max-w-3xl">
        <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <a href="/" className="text-lg font-black tracking-[0.17em] text-[#AA151B]">TAXIYA</a>
          <div className="flex items-center gap-1 rounded-full border border-[#E8D9D4] bg-white p-1">
            {(["es", "en", "ru", "fr"] as const).map((code) => <button key={code} type="button" onClick={() => setLanguage(code)} className={`rounded-full px-3 py-2 text-xs font-extrabold uppercase ${language === code ? "bg-[#AA151B] text-white" : "text-[#64766f]"}`}>{code}</button>)}
          </div>
        </header>
        <section className="rounded-[2rem] border border-[#F2E7E3] bg-white p-6 shadow-[0_24px_70px_-35px_rgba(13,54,46,0.28)] sm:p-9">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div><h1 className="text-3xl font-black tracking-tight">{t.title}</h1><p className="mt-2 text-sm text-[#64766f]">{t.subtitle}</p></div>
            <button type="button" onClick={() => void loadData()} disabled={loading} className="rounded-xl border border-[#E8D9D4] px-4 py-2.5 text-sm font-bold text-[#AA151B] disabled:opacity-50">{t.refresh}</button>
          </div>
          <div className="mt-7 rounded-2xl border border-[#E8D9D4] bg-[#FFFCF5] p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div><h2 className="font-extrabold">{t.payouts}</h2><p className="mt-1 text-sm text-[#64766f]">{t.payoutsText}</p></div>
              <button type="button" onClick={() => void setupPayouts()} disabled={payoutBusy} className="rounded-xl bg-[#AA151B] px-4 py-3 text-sm font-extrabold text-white disabled:opacity-60">{payoutBusy ? t.payoutsBusy : t.payouts} →</button>
            </div>
            {payoutStatusChecked && <p className={`mt-3 text-sm font-semibold ${payoutReady ? "text-[#AA151B]" : "text-[#80551b]"}`}>{payoutReady ? t.payoutReady : t.payoutPending}</p>}
            {payoutMessage && <p role="status" className="mt-3 text-sm text-[#80551b]">{payoutMessage}</p>}
          </div>
          {loading && <p className="mt-8 text-sm text-[#64766f]">{t.loading}</p>}
          {!loading && message && <p role="status" className="mt-7 rounded-xl bg-[#fff4e5] p-4 text-sm leading-6 text-[#80551b]">{message}</p>}
          {!loading && vehicles.length === 0 && !message && <div className="mt-7 rounded-xl bg-[#FFF9E6] p-5"><p className="text-sm text-[#64766f]">{t.empty}</p><a href="/register" className="mt-4 inline-block text-sm font-bold text-[#AA151B] hover:underline">{t.register} →</a></div>}
          {!loading && vehicles.length > 0 && <div className="mt-7 space-y-4">
            {vehicles.map((vehicle) => <article key={vehicle.id} className="rounded-2xl border border-[#F2E7E3] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="rounded-full bg-[#FFF4C2] px-3 py-1 text-xs font-extrabold uppercase text-[#AA151B]">{vehicle.service_type === "taxi" ? t.taxi : t.vtc}</span>
                <span className="text-xs font-bold text-[#64766f]">{statusLabel(vehicle.verification_status)}</span>
              </div>
              <h2 className="mt-4 text-lg font-extrabold">{vehicle.make} {vehicle.model}</h2>
              <p className="mt-1 text-sm text-[#64766f]">{vehicle.plate_number}</p>
              <p className="mt-2 text-xs text-[#8B7774]">{t.permit}: {vehicle.permit_reference || "—"}</p>
              {vehicle.verification_status === "approved" ? <>
                <p className={`mt-4 text-sm font-bold ${vehicle.is_online ? "text-[#AA151B]" : "text-[#64766f]"}`}>{vehicle.is_online ? t.available : t.unavailable}</p>
                <button type="button" disabled={saving === vehicle.id} onClick={() => void toggleAvailability(vehicle)} className="mt-3 rounded-xl bg-[#AA151B] px-4 py-3 text-sm font-extrabold text-white transition hover:bg-[#870F16] disabled:opacity-60">{saving === vehicle.id ? t.saving : vehicle.is_online ? t.disable : t.enable}</button>
              </> : <p className="mt-4 text-sm text-[#80551b]">{statusLabel(vehicle.verification_status)}</p>}
            </article>)}
          </div>}
          <div className="mt-10 border-t border-[#F2E7E3] pt-7">
            <h2 className="text-xl font-black">{t.openRequests}</h2>
            {!loading && openTrips.length === 0 && <p className="mt-4 rounded-xl bg-[#FFF9E6] p-5 text-sm text-[#64766f]">{t.noOpenRequests}</p>}
            <div className="mt-4 space-y-4">
              {openTrips.map((trip) => {
                const matchingVehicle = vehicles.find((vehicle) => vehicle.id === trip.vehicle_id && vehicle.verification_status === "approved" && vehicle.is_online && vehicle.is_available);
                return <article key={trip.offer_id} className="rounded-2xl border border-[#E8D9D4] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="rounded-full bg-[#FFF4C2] px-3 py-1 text-xs font-extrabold uppercase text-[#AA151B]">{trip.service_type === "taxi" ? t.taxi : t.vtc}</span>
                    <span className="text-xs font-semibold text-[#8B7774]">{new Date(trip.requested_at).toLocaleString(language === "ru" ? "ru-RU" : language === "fr" ? "fr-FR" : language === "en" ? "en-GB" : "es-ES")}</span>
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div><p className="text-xs font-bold uppercase text-[#8B7774]">{t.from}</p><p className="mt-1 text-sm font-semibold">{trip.pickup_address}</p></div>
                    <div><p className="text-xs font-bold uppercase text-[#8B7774]">{t.to}</p><p className="mt-1 text-sm font-semibold">{trip.destination_address}</p></div>
                  </div>
                  <p className="mt-4 text-xs font-semibold text-[#80551b]">{t.offerExpires} {new Date(trip.expires_at).toLocaleTimeString(language === "ru" ? "ru-RU" : language === "fr" ? "fr-FR" : language === "en" ? "en-GB" : "es-ES")}</p>
                  <div className="mt-4 flex flex-wrap gap-3">
                    {matchingVehicle ? <button type="button" disabled={saving === trip.id || trips.length > 0} onClick={() => void acceptTrip(trip)} className="rounded-xl bg-[#AA151B] px-4 py-3 text-sm font-extrabold text-white disabled:opacity-60">{saving === trip.id ? t.accepting : t.accept}</button> : <p className="self-center text-xs text-[#8B7774]">{t.unavailable}</p>}
                    <button type="button" disabled={saving === trip.id} onClick={() => void declineTrip(trip)} className="rounded-xl border border-[#E8D9D4] px-4 py-3 text-sm font-bold text-[#64766f] disabled:opacity-60">{t.decline}</button>
                  </div>
                </article>;
              })}
            </div>
          </div>
          <div className="mt-10 border-t border-[#F2E7E3] pt-7">
            <h2 className="text-xl font-black">{t.trips}</h2>
            <p className="mt-2 rounded-xl bg-[#FFF4C2] px-4 py-3 text-xs font-semibold text-[#870F16]" role="status">{gpsMessage || t.gpsWaiting}</p>
            {!loading && trips.length === 0 && <p className="mt-4 rounded-xl bg-[#FFF9E6] p-5 text-sm text-[#64766f]">{t.noTrips}</p>}
            <div className="mt-4 space-y-4">
              {trips.map((trip) => <article key={trip.id} className="rounded-2xl border border-[#E8D9D4] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="rounded-full bg-[#FFF4C2] px-3 py-1 text-xs font-extrabold uppercase text-[#AA151B]">{trip.service_type === "taxi" ? t.taxi : t.vtc}</span>
                  <span className="text-sm font-bold text-[#AA151B]">{tripStatus(trip.status)}</span>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div><p className="text-xs font-bold uppercase text-[#8B7774]">{t.from}</p><p className="mt-1 text-sm font-semibold">{trip.pickup_address}</p></div>
                  <div><p className="text-xs font-bold uppercase text-[#8B7774]">{t.to}</p><p className="mt-1 text-sm font-semibold">{trip.destination_address}</p></div>
                </div>
                <button type="button" disabled={saving === trip.id} onClick={() => void advanceTrip(trip)} className="mt-5 rounded-xl bg-[#AA151B] px-4 py-3 text-sm font-extrabold text-white disabled:opacity-60">{saving === trip.id ? t.saving : trip.status === "accepted" ? t.go : trip.status === "driver_arriving" ? t.start : t.complete}</button>
              </article>)}
            </div>
          </div>
          <div className="mt-8 flex flex-wrap items-center gap-5">
            <a href="/" className="text-sm font-bold text-[#AA151B] hover:underline">← {t.back}</a>
            <a href="/trips" className="text-sm font-bold text-[#AA151B] hover:underline">{language === "ru" ? "Мои поездки" : language === "fr" ? "Mes trajets" : language === "en" ? "My rides" : "Mis viajes"}</a>
          </div>
        </section>
      </div>
    </main>
  );
}
