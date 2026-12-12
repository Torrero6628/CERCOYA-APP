"use client";

import { getTaxiyaSession } from "@/lib/taxiya-session";
import { launchProvinces as spanishProvinces } from "@/lib/spanish-coverage";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import SpainMap, { type NearbyVehicleMarker } from "./components/SpainMap";
import { useTaxiyaLanguage } from "@/lib/use-taxiya-language";

type Service = "taxi" | "vtc";
type Tab = "ride" | "driver";
type Language = "es" | "en" | "ru" | "fr";

const copy = {
  es: {
    navHow: "Cómo funciona", navDrivers: "Conductores", switchDriver: "Soy conductor", switchPassenger: "Soy pasajero",
    eyebrow: "Movilidad inteligente en España", heroA: "Tu camino.", heroB: "A tu manera.",
    intro: "Encuentra un taxi o un VTC cuando lo necesites. Conectamos pasajeros y conductores para que moverse por España sea más sencillo.",
    rideTab: "Necesito un viaje", driverTab: "Quiero conducir", serviceLabel: "Selecciona el servicio",
    taxiSub: "Servicio de taxi", vtcSub: "Vehículo con conductor", pickup: "Punto de recogida", pickupPh: "¿Dónde te recogemos?", pickupProvince: "Provincia de recogida", pickupProvincePh: "Ej. Madrid, Alicante, Valencia",
    destination: "Destino", destinationPh: "¿A dónde vamos?", search: "Buscar vehículo",
    fillFields: "Completa el punto de recogida y el destino.", pickupGpsRequired: "Indica la provincia y confirma el punto de recogida con GPS antes de solicitar el vehículo.",
    ready: "Solicitud enviada. Estamos buscando un vehículo disponible.", loginRequired: "Inicia sesión para solicitar un viaje.", sending: "Enviando solicitud…", requestError: "No se pudo enviar la solicitud. Inténtalo de nuevo.", login: "Iniciar sesión", myTrips: "Mis viajes",
    driverTitle: "Conduce con TAXIYA", driverText: "Registra tu vehículo, indica cuándo estás disponible y recibe solicitudes de viaje. Taxi y VTC tendrán verificaciones de permisos separadas.",
    driverCta: "Quiero información", driverNote: "Crea tu cuenta de conductor y registra tu vehículo directamente aquí.",
    benefits: ["Taxi y VTC", "Conductores verificados", "16 provincias de lanzamiento"],
    mapLabel: "TAXIYA · España", mapTitle: "Tu movilidad, conectada", mapSub: "Una plataforma. Dos servicios.", mapChoose: "Elige cómo quieres viajar.",
    steps: ["PIDE", "ELIGE", "VIAJA"], twoServices: "Dos servicios",
    sectionEyebrow: "Sencillo desde el primer momento", sectionTitle: "Así funciona TAXIYA",
    stepsTitle: ["Indica tu destino", "Encuentra tu vehículo", "Disfruta del viaje"],
    stepsText: ["Dinos dónde estás y a dónde quieres ir.", "Conectaremos tu solicitud con las opciones disponibles.", "Viaja con conductores y vehículos verificados."],
    footer: "Movilidad conectada en 16 provincias de lanzamiento.", footerTag: "Taxi y VTC · Verificación de conductores",
    noticeDriver: "Ya puedes crear tu cuenta de conductor y registrar tu vehículo aquí.",
  },
  en: {
    navHow: "How it works", navDrivers: "Drivers", switchDriver: "I'm a driver", switchPassenger: "I'm a passenger",
    eyebrow: "Smart mobility in Spain", heroA: "Your journey.", heroB: "Your way.",
    intro: "Find a taxi or VTC whenever you need one. We connect passengers and drivers to make getting around Spain easier.",
    rideTab: "I need a ride", driverTab: "I want to drive", serviceLabel: "Choose your service",
    taxiSub: "Taxi service", vtcSub: "Private hire vehicle", pickup: "Pickup location", pickupPh: "Where should we pick you up?", pickupProvince: "Pickup province", pickupProvincePh: "e.g. Madrid, Alicante, Valencia",
    destination: "Destination", destinationPh: "Where are you going?", search: "Find a vehicle",
    fillFields: "Please enter your pickup location and destination.", pickupGpsRequired: "Select the province and confirm the pickup point with GPS before requesting a vehicle.",
    ready: "Request sent. We are looking for an available vehicle.", loginRequired: "Sign in to request a ride.", sending: "Sending request…", requestError: "Could not send your request. Please try again.", login: "Sign in", myTrips: "My rides",
    driverTitle: "Drive with TAXIYA", driverText: "Register your vehicle, set your availability and receive ride requests. Taxi and VTC permits will be checked separately.",
    driverCta: "I want to know more", driverNote: "Create your driver account and register your vehicle right here.",
    benefits: ["Taxi & VTC", "Verified drivers", "16 launch provinces"],
    mapLabel: "TAXIYA · Spain", mapTitle: "Your mobility, connected", mapSub: "One platform. Two services.", mapChoose: "Choose how you want to travel.",
    steps: ["REQUEST", "CHOOSE", "RIDE"], twoServices: "Two services",
    sectionEyebrow: "Simple from the very start", sectionTitle: "How TAXIYA works",
    stepsTitle: ["Enter your destination", "Find your vehicle", "Enjoy the ride"],
    stepsText: ["Tell us where you are and where you want to go.", "We'll match your request with available options.", "Travel with verified drivers and vehicles."],
    footer: "Connected mobility across 16 launch provinces.", footerTag: "Taxi & VTC · Driver verification",
    noticeDriver: "You can create your driver account and register your vehicle here now.",
  },
  ru: {
    navHow: "Как это работает", navDrivers: "Водителям", switchDriver: "Я водитель", switchPassenger: "Я пассажир",
    eyebrow: "Умная мобильность в Испании", heroA: "Твой маршрут.", heroB: "Твои правила.",
    intro: "Найди такси или VTC, когда это нужно. Мы соединяем пассажиров и водителей, чтобы поездки по Испании стали проще.",
    rideTab: "Мне нужна поездка", driverTab: "Хочу водить", serviceLabel: "Выберите услугу",
    taxiSub: "Такси", vtcSub: "Автомобиль с водителем", pickup: "Место подачи", pickupPh: "Откуда вас забрать?", pickupProvince: "Провинция подачи", pickupProvincePh: "Например: Madrid, Alicante, Valencia",
    destination: "Куда едем", destinationPh: "Укажите пункт назначения", search: "Найти машину",
    fillFields: "Укажите место подачи и пункт назначения.", pickupGpsRequired: "Выбери провинцию и подтверди точку подачи через GPS перед заказом машины.",
    ready: "Заявка отправлена. Ищем свободный автомобиль.", loginRequired: "Войди в аккаунт, чтобы заказать поездку.", sending: "Отправляем заявку…", requestError: "Не удалось отправить заявку. Попробуй ещё раз.", login: "Войти", myTrips: "Мои поездки",
    driverTitle: "Работай с TAXIYA", driverText: "Добавь автомобиль, укажи свободное время и получай заказы. Разрешения Taxi и VTC будут проверяться отдельно.",
    driverCta: "Хочу узнать больше", driverNote: "Создай аккаунт водителя и зарегистрируй автомобиль прямо здесь.",
    benefits: ["Taxi и VTC", "Проверка водителей", "16 провинций запуска"],
    mapLabel: "TAXIYA · Испания", mapTitle: "Твоя мобильность — на связи", mapSub: "Одна платформа. Две услуги.", mapChoose: "Выбери, как хочешь ехать.",
    steps: ["ЗАКАЖИ", "ВЫБЕРИ", "ЕДЬ"], twoServices: "Две услуги",
    sectionEyebrow: "Просто с самого начала", sectionTitle: "Как работает TAXIYA",
    stepsTitle: ["Укажи маршрут", "Найди автомобиль", "Наслаждайся поездкой"],
    stepsText: ["Укажи, где находишься и куда нужно приехать.", "Мы подберём доступные варианты.", "Поездка с проверенными водителями и автомобилями."],
    footer: "Поездки в 16 провинциях первого запуска.", footerTag: "Taxi и VTC · Проверка водителей",
    noticeDriver: "Уже можно создать аккаунт водителя и зарегистрировать автомобиль здесь.",
  },
  fr: {
    navHow: "Comment ça marche", navDrivers: "Chauffeurs", switchDriver: "Je suis chauffeur", switchPassenger: "Je suis passager",
    eyebrow: "Mobilité intelligente en Espagne", heroA: "Votre trajet.", heroB: "À votre façon.",
    intro: "Trouvez un taxi ou un VTC quand vous en avez besoin. Nous mettons en relation passagers et chauffeurs pour faciliter vos déplacements en Espagne.",
    rideTab: "Je veux un trajet", driverTab: "Je veux conduire", serviceLabel: "Choisissez votre service",
    taxiSub: "Service de taxi", vtcSub: "Voiture avec chauffeur", pickup: "Lieu de prise en charge", pickupPh: "Où venir vous chercher ?", pickupProvince: "Province de prise en charge", pickupProvincePh: "Ex. Madrid, Alicante, Valencia",
    destination: "Destination", destinationPh: "Où souhaitez-vous aller ?", search: "Trouver un véhicule",
    fillFields: "Veuillez indiquer le lieu de prise en charge et la destination.", pickupGpsRequired: "Sélectionnez la province et confirmez le lieu de prise en charge par GPS avant de demander un véhicule.",
    ready: "Demande envoyée. Nous recherchons un véhicule disponible.", loginRequired: "Connectez-vous pour demander un trajet.", sending: "Envoi de la demande…", requestError: "Impossible d’envoyer la demande. Réessayez.", login: "Se connecter", myTrips: "Mes trajets",
    driverTitle: "Devenez chauffeur TAXIYA", driverText: "Enregistrez votre véhicule, indiquez vos disponibilités et recevez des demandes de trajet. Les autorisations Taxi et VTC seront vérifiées séparément.",
    driverCta: "Je souhaite en savoir plus", driverNote: "Créez votre compte chauffeur et enregistrez votre véhicule directement ici.",
    benefits: ["Taxi et VTC", "Chauffeurs vérifiés", "16 provinces de lancement"],
    mapLabel: "TAXIYA · Espagne", mapTitle: "Votre mobilité, connectée", mapSub: "Une plateforme. Deux services.", mapChoose: "Choisissez votre façon de voyager.",
    steps: ["DEMANDEZ", "CHOISISSEZ", "VOYAGEZ"], twoServices: "Deux services",
    sectionEyebrow: "Simple dès le premier instant", sectionTitle: "Comment fonctionne TAXIYA",
    stepsTitle: ["Indiquez votre destination", "Trouvez votre véhicule", "Profitez du trajet"],
    stepsText: ["Dites-nous où vous êtes et où vous souhaitez aller.", "Nous associerons votre demande aux véhicules disponibles.", "Voyagez avec des chauffeurs et des véhicules vérifiés."],
    footer: "Mobilité connectée dans 16 provinces de lancement.", footerTag: "Taxi et VTC · Vérification des chauffeurs",
    noticeDriver: "Vous pouvez dès maintenant créer votre compte chauffeur et enregistrer votre véhicule ici.",
  },
} as const;

export default function Home() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("ride");
  const [service, setService] = useState<Service>("taxi");
  const [language, setLanguage] = useTaxiyaLanguage();
  const [pickup, setPickup] = useState("");
  const [pickupProvince, setPickupProvince] = useState("");
  const [destination, setDestination] = useState("");
  const [pickupCoordinates, setPickupCoordinates] = useState<{ latitude: number; longitude: number } | null>(null);
  const [nearbyVehicles, setNearbyVehicles] = useState<NearbyVehicleMarker[]>([]);
  const [locationBusy, setLocationBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const t = copy[language];

  useEffect(() => {
    if (!pickupCoordinates || !pickupProvince) return;
    const controller = new AbortController();
    let loadingNearby = false;
    const loadNearby = async () => {
      if (loadingNearby || controller.signal.aborted) return;
      loadingNearby = true;
      try {
        const session = await getTaxiyaSession();
        if (!session) {
          if (!controller.signal.aborted) setNearbyVehicles([]);
          return;
        }
        const params = new URLSearchParams({
          lat: String(pickupCoordinates.latitude),
          lng: String(pickupCoordinates.longitude),
          province: pickupProvince,
          service,
        });
        const response = await fetch("/api/vehicles/nearby?" + params.toString(), {
          headers: { Authorization: "Bearer " + session.access_token },
          cache: "no-store",
          signal: controller.signal,
        });
        const result = await response.json() as { vehicles?: NearbyVehicleMarker[] };
        if (!controller.signal.aborted) setNearbyVehicles(response.ok ? result.vehicles || [] : []);
      } catch {
        if (!controller.signal.aborted) setNearbyVehicles([]);
      } finally {
        loadingNearby = false;
      }
    };
    const first = window.setTimeout(() => { void loadNearby(); }, 250);
    const interval = window.setInterval(() => { void loadNearby(); }, 20_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(interval);
      controller.abort();
    };
  }, [pickupCoordinates, pickupProvince, service]);

  function capturePickupLocation() {
    if (!navigator.geolocation) {
      setNotice(language === "ru" ? "Геолокация не поддерживается этим браузером." : language === "fr" ? "La géolocalisation n’est pas prise en charge." : language === "en" ? "Geolocation is not supported by this browser." : "Este navegador no admite la geolocalización.");
      return;
    }
    setLocationBusy(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setPickupCoordinates({ latitude: position.coords.latitude, longitude: position.coords.longitude });
        setNearbyVehicles([]);
        setLocationBusy(false);
        setNotice(language === "ru" ? "Координаты подачи получены. Проверь, что адрес указан правильно." : language === "fr" ? "Position obtenue. Vérifiez que l’adresse de prise en charge est correcte." : language === "en" ? "Pickup coordinates captured. Make sure the pickup address is correct." : "Ubicación obtenida. Comprueba que la dirección de recogida sea correcta.");
      },
      () => {
        setLocationBusy(false);
        setNotice(language === "ru" ? "Не удалось получить геопозицию. Разреши доступ к местоположению и попробуй снова." : language === "fr" ? "Position indisponible. Autorisez l’accès à la localisation et réessayez." : language === "en" ? "Could not get your location. Allow location access and try again." : "No se pudo obtener tu ubicación. Permite el acceso a la ubicación e inténtalo de nuevo.");
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 10000 },
    );
  }

  async function requestRide(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!pickup.trim() || !destination.trim()) {
      setNotice(t.fillFields);
      return;
    }
    if (!pickupProvince || !pickupCoordinates) {
      setNotice(t.pickupGpsRequired);
      return;
    }
    const session = await getTaxiyaSession();
    if (!session) { setNotice(t.loginRequired); return; }
    setBusy(true);
    try {
      const headers = {
        "Content-Type": "application/json",
        Authorization: "Bearer " + session.access_token,
      };
      let response: Response;
      if (service === "vtc") {
        const quoteResponse = await fetch("/api/trips/book", {
          method: "POST",
          headers,
          body: JSON.stringify({
            action: "quote",
            service_type: "vtc",
            pickup_address: pickup.trim(),
            destination_address: destination.trim(),
            pickup_province: pickupProvince,
            pickup_latitude: pickupCoordinates.latitude,
            pickup_longitude: pickupCoordinates.longitude,
          }),
        });
        const quote = await quoteResponse.json().catch(() => ({})) as {
          quote_token?: string;
          amount_cents?: number;
          error?: string;
        };
        if (!quoteResponse.ok || !quote.quote_token || typeof quote.amount_cents !== "number") {
          throw new Error(quote.error || t.requestError);
        }
        const amount = (quote.amount_cents / 100).toLocaleString(
          language === "ru" ? "ru-RU" : language === "fr" ? "fr-FR" : language === "en" ? "en-GB" : "es-ES",
          { style: "currency", currency: "EUR" },
        );
        const confirmation = language === "ru"
          ? "Цена VTC по рассчитанному маршруту: " + amount + ".\nЦена зафиксирована на 5 минут. Подтверждаешь заказ?"
          : language === "fr"
            ? "Prix VTC pour cet itinéraire : " + amount + ".\nLe prix est valable 5 minutes. Confirmer la réservation ?"
            : language === "en"
              ? "VTC price for this route: " + amount + ".\nThe quote is valid for 5 minutes. Confirm the booking?"
              : "Precio VTC para esta ruta: " + amount + ".\nEl precio es válido durante 5 minutos. ¿Confirmas la reserva?";
        if (!window.confirm(confirmation)) return;
        response = await fetch("/api/trips/book", {
          method: "POST",
          headers,
          body: JSON.stringify({ action: "create", quote_token: quote.quote_token }),
        });
      } else {
        const requestId = sessionStorage.getItem("taxiya_taxi_request_id") || crypto.randomUUID();
        sessionStorage.setItem("taxiya_taxi_request_id", requestId);
        response = await fetch("/api/trips/book", {
          method: "POST",
          headers,
          body: JSON.stringify({
            action: "taxi_create",
            request_id: requestId,
            service_type: "taxi",
            pickup_address: pickup.trim(),
            destination_address: destination.trim(),
            pickup_province: pickupProvince,
            pickup_latitude: pickupCoordinates.latitude,
            pickup_longitude: pickupCoordinates.longitude,
          }),
        });
      }
      if (!response.ok) {
        const result = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(result.error || t.requestError);
      }
      const created = await response.json().catch(() => ({})) as { trip_id?: string };
      if (!created.trip_id) throw new Error(t.requestError);
      sessionStorage.removeItem("taxiya_taxi_request_id");
      setNotice(t.ready);
      setPickup(""); setDestination(""); setPickupCoordinates(null); setNearbyVehicles([]);
      router.push("/trips");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : t.requestError);
    } finally { setBusy(false); }
  }

  return (
    <main className="min-h-screen bg-white text-[#28191A]">\n      <div aria-hidden="true" className="h-3 w-full bg-[#AA151B]"><div className="mx-auto h-full w-2/3 bg-[#F1BF00]" /></div>
      <header className="mx-auto flex w-full flex-wrap items-center justify-between gap-4 border-b-[8px] border-[#AA151B] bg-[#F1BF00] px-5 py-5 text-[#AA151B] shadow-sm sm:px-8">
        <a href="#" className="flex items-center gap-3" aria-label="TAXIYA">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#AA151B] text-2xl font-black text-[#F1BF00]">T</span>
          <span className="text-xl font-black tracking-[0.17em]">TAXIYA</span>
        </a>
        <div className="order-3 flex w-full items-center justify-center gap-1 rounded-full border border-[#E8D9D4] bg-white p-1 sm:order-none sm:w-auto">
          {(["es", "en", "ru", "fr"] as const).map((code) => (
            <button key={code} type="button" onClick={() => { setLanguage(code); setNotice(""); }} aria-pressed={language === code} className={`min-w-10 rounded-full px-3 py-2 text-xs font-extrabold uppercase transition ${language === code ? "bg-[#F1BF00] text-[#AA151B]" : "text-[#625B5B] hover:bg-[#F1BF00]"}`}>
              {code}
            </button>
          ))}
        </div>
        <nav className="hidden gap-8 text-sm font-semibold text-[#625B5B] md:flex">
          <a href="#como-funciona" className="hover:text-[#AA151B]">{t.navHow}</a>
          <a href="#conductores" className="hover:text-[#AA151B]">{t.navDrivers}</a>
        </nav>
        <button onClick={() => { setTab(tab === "ride" ? "driver" : "ride"); setNotice(""); }} className="rounded-full border border-[#E8D9D4] bg-white px-4 py-2.5 text-sm font-bold hover:border-[#AA151B]">
          {tab === "ride" ? t.switchDriver : t.switchPassenger}
        </button>
      </header>

      <section className="mx-auto grid max-w-7xl items-center gap-12 px-5 pb-20 pt-9 sm:px-8 lg:grid-cols-2 lg:gap-16 lg:pb-28 lg:pt-16">
        <div>
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#F1BF00] bg-white px-4 py-2 text-xs font-extrabold uppercase tracking-[0.14em] text-[#AA151B]">
            <span className="h-2 w-2 rounded-full bg-[#F1BF00]" /> {t.eyebrow}
          </div>
          <h1 className="max-w-2xl text-5xl font-black leading-[1.04] tracking-[-0.055em] sm:text-6xl lg:text-7xl">
            {t.heroA}<br /><span className="text-[#AA151B] underline decoration-[#F1BF00] decoration-[7px] underline-offset-[8px]">{t.heroB}</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-[#625B5B]">{t.intro}</p>

          <div className="mt-9 max-w-xl rounded-[2rem] border border-[#F2E7E3] bg-white p-5 shadow-[0_24px_70px_-35px_rgba(170,21,27,0.22)] sm:p-7">
            <div className="mb-6 flex rounded-2xl bg-[#F1BF00] p-1.5">
              <button onClick={() => { setTab("ride"); setNotice(""); }} className={`flex-1 rounded-xl px-3 py-3 text-sm font-bold transition ${tab === "ride" ? "bg-[#F1BF00] text-[#AA151B] shadow" : "text-[#625B5B]"}`}>{t.rideTab}</button>
              <button onClick={() => { setTab("driver"); setNotice(""); }} className={`flex-1 rounded-xl px-3 py-3 text-sm font-bold transition ${tab === "driver" ? "bg-[#F1BF00] text-[#AA151B] shadow" : "text-[#625B5B]"}`}>{t.driverTab}</button>
            </div>

            {tab === "ride" ? (
              <form onSubmit={requestRide}>
                <p className="mb-3 text-xs font-extrabold uppercase tracking-[0.13em] text-[#625B5B]">{t.serviceLabel}</p>
                <div className="mb-5 grid grid-cols-2 gap-3">
                  <button type="button" onClick={() => { setService("taxi"); setNotice(""); }} className={`rounded-2xl border p-4 text-left transition ${service === "taxi" ? "border-[#AA151B] bg-[#F1BF00] ring-1 ring-[#AA151B]" : "border-[#F2E7E3] hover:border-[#F1BF00]"}`}>
                    <span className="text-2xl">🚕</span><span className="mt-2 block font-extrabold">Taxi</span><span className="mt-1 block text-xs text-[#625B5B]">{t.taxiSub}</span>
                  </button>
                  <button type="button" onClick={() => { setService("vtc"); setNotice(""); }} className={`rounded-2xl border p-4 text-left transition ${service === "vtc" ? "border-[#AA151B] bg-[#F1BF00] ring-1 ring-[#AA151B]" : "border-[#F2E7E3] hover:border-[#F1BF00]"}`}>
                    <span className="text-2xl">🚘</span><span className="mt-2 block font-extrabold">VTC</span><span className="mt-1 block text-xs text-[#625B5B]">{t.vtcSub}</span>
                  </button>
                </div>
                <label htmlFor="pickup" className="mb-2 block text-sm font-bold">{t.pickup}</label>
                <input id="pickup" required maxLength={300} autoComplete="street-address" value={pickup} onChange={(e) => { setPickup(e.target.value); setPickupCoordinates(null); setNearbyVehicles([]); setNotice(""); }} placeholder={t.pickupPh} className="mb-3 w-full rounded-xl border border-[#E8D9D4] bg-white px-4 py-3.5 text-sm outline-none focus:border-[#AA151B] focus:ring-4 focus:ring-[#AA151B]/10" />
                <label htmlFor="pickupProvince" className="mb-2 block text-sm font-bold">{t.pickupProvince}</label>
                <select id="pickupProvince" required value={pickupProvince} onChange={(e) => { setPickupProvince(e.target.value); setPickupCoordinates(null); setNearbyVehicles([]); setNotice(""); }} className="mb-3 w-full rounded-xl border border-[#E8D9D4] bg-white px-4 py-3.5 text-sm outline-none focus:border-[#AA151B] focus:ring-4 focus:ring-[#AA151B]/10"><option value="">{t.pickupProvincePh}</option>{spanishProvinces.map((province) => <option key={province} value={province}>{province}</option>)}</select>
                <button type="button" onClick={capturePickupLocation} disabled={locationBusy} className="mb-4 rounded-lg border border-[#F1BF00] px-3 py-2 text-xs font-bold text-[#AA151B] disabled:opacity-50">{locationBusy ? (language === "ru" ? "Определяем…" : language === "fr" ? "Localisation…" : language === "en" ? "Locating…" : "Localizando…") : (language === "ru" ? "Уточнить точку подачи по GPS" : language === "fr" ? "Préciser le départ par GPS" : language === "en" ? "Pin pickup with GPS" : "Precisar recogida con GPS")}</button>
                {pickupCoordinates && <p className="mb-4 text-xs text-[#625B5B]">GPS: {pickupCoordinates.latitude.toFixed(5)}, {pickupCoordinates.longitude.toFixed(5)}</p>}
                <label htmlFor="destination" className="mb-2 block text-sm font-bold">{t.destination}</label>
                <input id="destination" required maxLength={300} value={destination} onChange={(e) => { setDestination(e.target.value); setNotice(""); }} placeholder={t.destinationPh} className="w-full rounded-xl border border-[#E8D9D4] bg-white px-4 py-3.5 text-sm outline-none focus:border-[#AA151B] focus:ring-4 focus:ring-[#AA151B]/10" />
                <button type="submit" disabled={busy} className="mt-5 w-full rounded-xl bg-[#AA151B] px-5 py-4 font-extrabold text-white shadow-lg shadow-red-900/20 transition hover:-translate-y-0.5 hover:bg-[#870F16] disabled:cursor-wait disabled:opacity-60">{busy ? t.sending : t.search} <span aria-hidden="true">→</span></button>
                <div className="mt-3 flex items-center justify-center gap-4 text-sm font-bold"><a href="/login" className="text-[#AA151B] hover:underline">{t.login}</a><a href="/register" className="text-[#AA151B] hover:underline">{language === "ru" ? "Создать аккаунт" : language === "fr" ? "Créer un compte" : language === "en" ? "Create account" : "Crear cuenta"}</a><a href="/trips" className="text-[#AA151B] hover:underline">{t.myTrips}</a><a href="/driver" className="text-[#AA151B] hover:underline">{language === "ru" ? "Кабинет водителя" : language === "fr" ? "Espace chauffeur" : language === "en" ? "Driver dashboard" : "Panel conductor"}</a></div>
                {notice && <p role="status" className="mt-4 rounded-xl bg-[#F1BF00] p-3 text-sm leading-6 text-[#870F16]">{notice}</p>}
              </form>
            ) : (
              <div>
                <div className="rounded-2xl bg-[#F1BF00] p-5">
                  <p className="text-lg font-extrabold">{t.driverTitle}</p>
                  <p className="mt-2 text-sm leading-6 text-[#625B5B]">{t.driverText}</p>
                </div>
                <a href="/register" className="mt-5 block w-full rounded-xl bg-[#AA151B] px-5 py-4 text-center font-extrabold text-white transition hover:bg-[#870F16]">{t.driverCta} →</a>
                <p className="mt-3 text-center text-xs text-[#625B5B]">{t.driverNote}</p>
                {notice && <p role="status" className="mt-4 rounded-xl bg-[#F1BF00] p-3 text-sm leading-6 text-[#870F16]">{notice}</p>}
              </div>
            )}
          </div>
          <div className="mt-7 flex flex-wrap gap-x-6 gap-y-3 text-sm font-semibold text-[#625B5B]">
            {t.benefits.map((benefit) => <span key={benefit}>✓ {benefit}</span>)}
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-[590px]">
          <SpainMap vehicles={nearbyVehicles} pickup={pickupCoordinates} language={language} />
        </div>
      </section>

      <section id="como-funciona" className="border-t border-[#F2E7E3] bg-white px-5 py-16 sm:px-8 lg:py-20">
        <div className="mx-auto max-w-7xl">
          <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-[#AA151B]">{t.sectionEyebrow}</p>
          <h2 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">{t.sectionTitle}</h2>
          <div className="mt-9 grid gap-5 md:grid-cols-3">
            {t.stepsTitle.map((title, index) => (
              <article key={title} className="rounded-3xl border border-[#F2E7E3] bg-white p-6">
                <span className="text-sm font-black text-[#AA151B]">0{index + 1}</span>
                <h3 className="mt-5 text-lg font-extrabold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-[#625B5B]">{t.stepsText[index]}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <footer id="conductores" className="bg-[#AA151B] px-5 py-10 text-white sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div><p className="text-lg font-black tracking-[0.16em]">TAXIYA</p><p className="mt-1 text-sm text-white/80">{t.footer}</p></div>
          <p className="text-sm text-white/80">{t.footerTag}</p>
          <p className="text-xs text-white/65">© TAXIYA</p>
        </div>
      </footer>
    </main>
  );
}
