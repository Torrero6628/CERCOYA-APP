"use client";

import { useState, type FormEvent } from "react";

type Service = "taxi" | "vtc";
type Tab = "ride" | "driver";
type Language = "es" | "en" | "ru" | "fr";

const copy = {
  es: {
    navHow: "Cómo funciona", navDrivers: "Conductores", switchDriver: "Soy conductor", switchPassenger: "Soy pasajero",
    eyebrow: "Movilidad inteligente en España", heroA: "Tu camino.", heroB: "A tu manera.",
    intro: "Encuentra un taxi o un VTC cuando lo necesites. Conectamos pasajeros y conductores para que moverse por España sea más sencillo.",
    rideTab: "Necesito un viaje", driverTab: "Quiero conducir", serviceLabel: "Selecciona el servicio",
    taxiSub: "Servicio de taxi", vtcSub: "Vehículo con conductor", pickup: "Punto de recogida", pickupPh: "¿Dónde te recogemos?",
    destination: "Destino", destinationPh: "¿A dónde vamos?", search: "Buscar vehículo",
    fillFields: "Completa el punto de recogida y el destino.",
    ready: "Solicitud enviada. Estamos buscando un vehículo disponible.", loginRequired: "Inicia sesión para solicitar un viaje.", sending: "Enviando solicitud…", requestError: "No se pudo enviar la solicitud. Inténtalo de nuevo.", login: "Iniciar sesión", myTrips: "Mis viajes",
    driverTitle: "Conduce con TAXIYA", driverText: "Registra tu vehículo, indica cuándo estás disponible y recibe solicitudes de viaje. Taxi y VTC tendrán verificaciones de permisos separadas.",
    driverCta: "Quiero información", driverNote: "Crea tu cuenta de conductor y registra tu vehículo directamente aquí.",
    benefits: ["Taxi y VTC", "Conductores verificados", "Toda España"],
    mapLabel: "TAXIYA · España", mapTitle: "Tu movilidad, conectada", mapSub: "Una plataforma. Dos servicios.", mapChoose: "Elige cómo quieres viajar.",
    steps: ["PIDE", "ELIGE", "VIAJA"], twoServices: "Dos servicios",
    sectionEyebrow: "Sencillo desde el primer momento", sectionTitle: "Así funciona TAXIYA",
    stepsTitle: ["Indica tu destino", "Encuentra tu vehículo", "Disfruta del viaje"],
    stepsText: ["Dinos dónde estás y a dónde quieres ir.", "Conectaremos tu solicitud con las opciones disponibles.", "Viaja con conductores y vehículos verificados."],
    footer: "Movilidad conectada para toda España.", footerTag: "Taxi y VTC · Verificación de conductores",
    noticeDriver: "Ya puedes crear tu cuenta de conductor y registrar tu vehículo aquí.",
  },
  en: {
    navHow: "How it works", navDrivers: "Drivers", switchDriver: "I'm a driver", switchPassenger: "I'm a passenger",
    eyebrow: "Smart mobility in Spain", heroA: "Your journey.", heroB: "Your way.",
    intro: "Find a taxi or VTC whenever you need one. We connect passengers and drivers to make getting around Spain easier.",
    rideTab: "I need a ride", driverTab: "I want to drive", serviceLabel: "Choose your service",
    taxiSub: "Taxi service", vtcSub: "Private hire vehicle", pickup: "Pickup location", pickupPh: "Where should we pick you up?",
    destination: "Destination", destinationPh: "Where are you going?", search: "Find a vehicle",
    fillFields: "Please enter your pickup location and destination.",
    ready: "Request sent. We are looking for an available vehicle.", loginRequired: "Sign in to request a ride.", sending: "Sending request…", requestError: "Could not send your request. Please try again.", login: "Sign in", myTrips: "My rides",
    driverTitle: "Drive with TAXIYA", driverText: "Register your vehicle, set your availability and receive ride requests. Taxi and VTC permits will be checked separately.",
    driverCta: "I want to know more", driverNote: "Create your driver account and register your vehicle right here.",
    benefits: ["Taxi & VTC", "Verified drivers", "All across Spain"],
    mapLabel: "TAXIYA · Spain", mapTitle: "Your mobility, connected", mapSub: "One platform. Two services.", mapChoose: "Choose how you want to travel.",
    steps: ["REQUEST", "CHOOSE", "RIDE"], twoServices: "Two services",
    sectionEyebrow: "Simple from the very start", sectionTitle: "How TAXIYA works",
    stepsTitle: ["Enter your destination", "Find your vehicle", "Enjoy the ride"],
    stepsText: ["Tell us where you are and where you want to go.", "We'll match your request with available options.", "Travel with verified drivers and vehicles."],
    footer: "Connected mobility across Spain.", footerTag: "Taxi & VTC · Driver verification",
    noticeDriver: "You can create your driver account and register your vehicle here now.",
  },
  ru: {
    navHow: "Как это работает", navDrivers: "Водителям", switchDriver: "Я водитель", switchPassenger: "Я пассажир",
    eyebrow: "Умная мобильность в Испании", heroA: "Твой маршрут.", heroB: "Твои правила.",
    intro: "Найди такси или VTC, когда это нужно. Мы соединяем пассажиров и водителей, чтобы поездки по Испании стали проще.",
    rideTab: "Мне нужна поездка", driverTab: "Хочу водить", serviceLabel: "Выберите услугу",
    taxiSub: "Такси", vtcSub: "Автомобиль с водителем", pickup: "Место подачи", pickupPh: "Откуда вас забрать?",
    destination: "Куда едем", destinationPh: "Укажите пункт назначения", search: "Найти машину",
    fillFields: "Укажите место подачи и пункт назначения.",
    ready: "Заявка отправлена. Ищем свободный автомобиль.", loginRequired: "Войди в аккаунт, чтобы заказать поездку.", sending: "Отправляем заявку…", requestError: "Не удалось отправить заявку. Попробуй ещё раз.", login: "Войти", myTrips: "Мои поездки",
    driverTitle: "Работай с TAXIYA", driverText: "Добавь автомобиль, укажи свободное время и получай заказы. Разрешения Taxi и VTC будут проверяться отдельно.",
    driverCta: "Хочу узнать больше", driverNote: "Создай аккаунт водителя и зарегистрируй автомобиль прямо здесь.",
    benefits: ["Taxi и VTC", "Проверка водителей", "Вся Испания"],
    mapLabel: "TAXIYA · Испания", mapTitle: "Твоя мобильность — на связи", mapSub: "Одна платформа. Две услуги.", mapChoose: "Выбери, как хочешь ехать.",
    steps: ["ЗАКАЖИ", "ВЫБЕРИ", "ЕДЬ"], twoServices: "Две услуги",
    sectionEyebrow: "Просто с самого начала", sectionTitle: "Как работает TAXIYA",
    stepsTitle: ["Укажи маршрут", "Найди автомобиль", "Наслаждайся поездкой"],
    stepsText: ["Укажи, где находишься и куда нужно приехать.", "Мы подберём доступные варианты.", "Поездка с проверенными водителями и автомобилями."],
    footer: "Удобные поездки по всей Испании.", footerTag: "Taxi и VTC · Проверка водителей",
    noticeDriver: "Уже можно создать аккаунт водителя и зарегистрировать автомобиль здесь.",
  },
  fr: {
    navHow: "Comment ça marche", navDrivers: "Chauffeurs", switchDriver: "Je suis chauffeur", switchPassenger: "Je suis passager",
    eyebrow: "Mobilité intelligente en Espagne", heroA: "Votre trajet.", heroB: "À votre façon.",
    intro: "Trouvez un taxi ou un VTC quand vous en avez besoin. Nous mettons en relation passagers et chauffeurs pour faciliter vos déplacements en Espagne.",
    rideTab: "Je veux un trajet", driverTab: "Je veux conduire", serviceLabel: "Choisissez votre service",
    taxiSub: "Service de taxi", vtcSub: "Voiture avec chauffeur", pickup: "Lieu de prise en charge", pickupPh: "Où venir vous chercher ?",
    destination: "Destination", destinationPh: "Où souhaitez-vous aller ?", search: "Trouver un véhicule",
    fillFields: "Veuillez indiquer le lieu de prise en charge et la destination.",
    ready: "Demande envoyée. Nous recherchons un véhicule disponible.", loginRequired: "Connectez-vous pour demander un trajet.", sending: "Envoi de la demande…", requestError: "Impossible d’envoyer la demande. Réessayez.", login: "Se connecter", myTrips: "Mes trajets",
    driverTitle: "Devenez chauffeur TAXIYA", driverText: "Enregistrez votre véhicule, indiquez vos disponibilités et recevez des demandes de trajet. Les autorisations Taxi et VTC seront vérifiées séparément.",
    driverCta: "Je souhaite en savoir plus", driverNote: "Créez votre compte chauffeur et enregistrez votre véhicule directement ici.",
    benefits: ["Taxi et VTC", "Chauffeurs vérifiés", "Toute l'Espagne"],
    mapLabel: "TAXIYA · Espagne", mapTitle: "Votre mobilité, connectée", mapSub: "Une plateforme. Deux services.", mapChoose: "Choisissez votre façon de voyager.",
    steps: ["DEMANDEZ", "CHOISISSEZ", "VOYAGEZ"], twoServices: "Deux services",
    sectionEyebrow: "Simple dès le premier instant", sectionTitle: "Comment fonctionne TAXIYA",
    stepsTitle: ["Indiquez votre destination", "Trouvez votre véhicule", "Profitez du trajet"],
    stepsText: ["Dites-nous où vous êtes et où vous souhaitez aller.", "Nous associerons votre demande aux véhicules disponibles.", "Voyagez avec des chauffeurs et des véhicules vérifiés."],
    footer: "La mobilité connectée dans toute l'Espagne.", footerTag: "Taxi et VTC · Vérification des chauffeurs",
    noticeDriver: "Vous pouvez dès maintenant créer votre compte chauffeur et enregistrer votre véhicule ici.",
  },
} as const;

export default function Home() {
  const [tab, setTab] = useState<Tab>("ride");
  const [service, setService] = useState<Service>("taxi");
  const [language, setLanguage] = useState<Language>("es");
  const [pickup, setPickup] = useState("");
  const [destination, setDestination] = useState("");
  const [pickupCoordinates, setPickupCoordinates] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locationBusy, setLocationBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const t = copy[language];

  function capturePickupLocation() {
    if (!navigator.geolocation) {
      setNotice(language === "ru" ? "Геолокация не поддерживается этим браузером." : language === "fr" ? "La géolocalisation n’est pas prise en charge." : language === "en" ? "Geolocation is not supported by this browser." : "Este navegador no admite la geolocalización.");
      return;
    }
    setLocationBusy(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setPickupCoordinates({ latitude: position.coords.latitude, longitude: position.coords.longitude });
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
    const rawSession = localStorage.getItem("taxiya_session");
    if (!rawSession) { setNotice(t.loginRequired); return; }
    let session: { access_token?: string; user_id?: string };
    try { session = JSON.parse(rawSession); } catch { localStorage.removeItem("taxiya_session"); setNotice(t.loginRequired); return; }
    if (!session.access_token || !session.user_id) { localStorage.removeItem("taxiya_session"); setNotice(t.loginRequired); return; }
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) { setNotice(t.requestError); return; }
    setBusy(true);
    try {
      const response = await fetch(url + "/rest/v1/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: key, Authorization: "Bearer " + session.access_token, Prefer: "return=representation" },
        body: JSON.stringify({ passenger_id: session.user_id, service_type: service, pickup_address: pickup.trim(), destination_address: destination.trim(), ...(pickupCoordinates ? { pickup_latitude: pickupCoordinates.latitude, pickup_longitude: pickupCoordinates.longitude } : {}) }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.message || result.details || t.requestError);
      }
      setNotice(t.ready);
      setPickup(""); setDestination(""); setPickupCoordinates(null);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : t.requestError);
    } finally { setBusy(false); }
  }

  return (
    <main className="min-h-screen bg-[#f5f8f6] text-[#172a25]">
      <header className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <a href="#" className="flex items-center gap-3" aria-label="TAXIYA">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#087b67] text-2xl font-black text-white">T</span>
          <span className="text-xl font-black tracking-[0.17em]">TAXIYA</span>
        </a>
        <div className="order-3 flex w-full items-center justify-center gap-1 rounded-full border border-[#dbe7e1] bg-white p-1 sm:order-none sm:w-auto">
          {(["es", "en", "ru", "fr"] as const).map((code) => (
            <button key={code} type="button" onClick={() => { setLanguage(code); setNotice(""); }} aria-pressed={language === code} className={`min-w-10 rounded-full px-3 py-2 text-xs font-extrabold uppercase transition ${language === code ? "bg-[#087b67] text-white" : "text-[#64766f] hover:bg-[#edf5f0]"}`}>
              {code}
            </button>
          ))}
        </div>
        <nav className="hidden gap-8 text-sm font-semibold text-[#61736c] md:flex">
          <a href="#como-funciona" className="hover:text-[#087b67]">{t.navHow}</a>
          <a href="#conductores" className="hover:text-[#087b67]">{t.navDrivers}</a>
        </nav>
        <button onClick={() => { setTab(tab === "ride" ? "driver" : "ride"); setNotice(""); }} className="rounded-full border border-[#dbe7e1] bg-white px-4 py-2.5 text-sm font-bold hover:border-[#087b67]">
          {tab === "ride" ? t.switchDriver : t.switchPassenger}
        </button>
      </header>

      <section className="mx-auto grid max-w-7xl items-center gap-12 px-5 pb-20 pt-9 sm:px-8 lg:grid-cols-2 lg:gap-16 lg:pb-28 lg:pt-16">
        <div>
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#cce6dc] bg-white px-4 py-2 text-xs font-extrabold uppercase tracking-[0.14em] text-[#087b67]">
            <span className="h-2 w-2 rounded-full bg-[#21a77d]" /> {t.eyebrow}
          </div>
          <h1 className="max-w-2xl text-5xl font-black leading-[1.04] tracking-[-0.055em] sm:text-6xl lg:text-7xl">
            {t.heroA}<br /><span className="text-[#087b67]">{t.heroB}</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-[#64766f]">{t.intro}</p>

          <div className="mt-9 max-w-xl rounded-[2rem] border border-[#e2ebe6] bg-white p-5 shadow-[0_24px_70px_-35px_rgba(13,54,46,0.28)] sm:p-7">
            <div className="mb-6 flex rounded-2xl bg-[#f0f5f2] p-1.5">
              <button onClick={() => { setTab("ride"); setNotice(""); }} className={`flex-1 rounded-xl px-3 py-3 text-sm font-bold transition ${tab === "ride" ? "bg-[#087b67] text-white shadow" : "text-[#64766f]"}`}>{t.rideTab}</button>
              <button onClick={() => { setTab("driver"); setNotice(""); }} className={`flex-1 rounded-xl px-3 py-3 text-sm font-bold transition ${tab === "driver" ? "bg-[#087b67] text-white shadow" : "text-[#64766f]"}`}>{t.driverTab}</button>
            </div>

            {tab === "ride" ? (
              <form onSubmit={requestRide}>
                <p className="mb-3 text-xs font-extrabold uppercase tracking-[0.13em] text-[#82918a]">{t.serviceLabel}</p>
                <div className="mb-5 grid grid-cols-2 gap-3">
                  <button type="button" onClick={() => { setService("taxi"); setNotice(""); }} className={`rounded-2xl border p-4 text-left transition ${service === "taxi" ? "border-[#087b67] bg-[#edf8f3] ring-1 ring-[#087b67]" : "border-[#e2ebe6] hover:border-[#a7c8ba]"}`}>
                    <span className="text-2xl">🚕</span><span className="mt-2 block font-extrabold">Taxi</span><span className="mt-1 block text-xs text-[#82918a]">{t.taxiSub}</span>
                  </button>
                  <button type="button" onClick={() => { setService("vtc"); setNotice(""); }} className={`rounded-2xl border p-4 text-left transition ${service === "vtc" ? "border-[#087b67] bg-[#edf8f3] ring-1 ring-[#087b67]" : "border-[#e2ebe6] hover:border-[#a7c8ba]"}`}>
                    <span className="text-2xl">🚘</span><span className="mt-2 block font-extrabold">VTC</span><span className="mt-1 block text-xs text-[#82918a]">{t.vtcSub}</span>
                  </button>
                </div>
                <label htmlFor="pickup" className="mb-2 block text-sm font-bold">{t.pickup}</label>
                <input id="pickup" required maxLength={300} autoComplete="street-address" value={pickup} onChange={(e) => { setPickup(e.target.value); setPickupCoordinates(null); setNotice(""); }} placeholder={t.pickupPh} className="mb-3 w-full rounded-xl border border-[#dce7e1] bg-[#fbfdfc] px-4 py-3.5 text-sm outline-none focus:border-[#087b67] focus:ring-4 focus:ring-[#087b67]/10" />
                <button type="button" onClick={capturePickupLocation} disabled={locationBusy} className="mb-4 rounded-lg border border-[#b8d9cb] px-3 py-2 text-xs font-bold text-[#087b67] disabled:opacity-50">{locationBusy ? (language === "ru" ? "Определяем…" : language === "fr" ? "Localisation…" : language === "en" ? "Locating…" : "Localizando…") : (language === "ru" ? "Уточнить точку подачи по GPS" : language === "fr" ? "Préciser le départ par GPS" : language === "en" ? "Pin pickup with GPS" : "Precisar recogida con GPS")}</button>
                {pickupCoordinates && <p className="mb-4 text-xs text-[#64766f]">GPS: {pickupCoordinates.latitude.toFixed(5)}, {pickupCoordinates.longitude.toFixed(5)}</p>}
                <label htmlFor="destination" className="mb-2 block text-sm font-bold">{t.destination}</label>
                <input id="destination" required maxLength={300} value={destination} onChange={(e) => { setDestination(e.target.value); setNotice(""); }} placeholder={t.destinationPh} className="w-full rounded-xl border border-[#dce7e1] bg-[#fbfdfc] px-4 py-3.5 text-sm outline-none focus:border-[#087b67] focus:ring-4 focus:ring-[#087b67]/10" />
                <button type="submit" disabled={busy} className="mt-5 w-full rounded-xl bg-[#087b67] px-5 py-4 font-extrabold text-white shadow-lg shadow-emerald-900/15 transition hover:-translate-y-0.5 hover:bg-[#066653] disabled:cursor-wait disabled:opacity-60">{busy ? t.sending : t.search} <span aria-hidden="true">→</span></button>
                <div className="mt-3 flex items-center justify-center gap-4 text-sm font-bold"><a href="/login" className="text-[#087b67] hover:underline">{t.login}</a><a href="/register" className="text-[#087b67] hover:underline">Crear cuenta / Register</a><a href="/trips" className="text-[#087b67] hover:underline">{t.myTrips}</a><a href="/driver" className="text-[#087b67] hover:underline">{language === "ru" ? "Кабинет водителя" : language === "fr" ? "Espace chauffeur" : language === "en" ? "Driver dashboard" : "Panel conductor"}</a></div>
                {notice && <p role="status" className="mt-4 rounded-xl bg-[#edf8f3] p-3 text-sm leading-6 text-[#176b59]">{notice}</p>}
              </form>
            ) : (
              <div>
                <div className="rounded-2xl bg-[#f0f7f3] p-5">
                  <p className="text-lg font-extrabold">{t.driverTitle}</p>
                  <p className="mt-2 text-sm leading-6 text-[#64766f]">{t.driverText}</p>
                </div>
                <a href="/register" className="mt-5 block w-full rounded-xl bg-[#087b67] px-5 py-4 text-center font-extrabold text-white transition hover:bg-[#066653]">{t.driverCta} →</a>
                <p className="mt-3 text-center text-xs text-[#82918a]">{t.driverNote}</p>
                {notice && <p role="status" className="mt-4 rounded-xl bg-[#edf8f3] p-3 text-sm leading-6 text-[#176b59]">{notice}</p>}
              </div>
            )}
          </div>
          <div className="mt-7 flex flex-wrap gap-x-6 gap-y-3 text-sm font-semibold text-[#64766f]">
            {t.benefits.map((benefit) => <span key={benefit}>✓ {benefit}</span>)}
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-[590px]">
          <div className="absolute -right-8 -top-8 h-64 w-64 rounded-full bg-[#cceadd] blur-3xl" />
          <div className="absolute -bottom-8 -left-8 h-64 w-64 rounded-full bg-[#dce9f5] blur-3xl" />
          <div className="relative rounded-[2.5rem] border border-white bg-[#e2eee7] p-3 shadow-[0_35px_90px_-35px_rgba(13,54,46,0.35)] sm:p-5">
            <div className="relative min-h-[440px] overflow-hidden rounded-[2rem] bg-[#d8e8df] sm:min-h-[520px]">
              <div aria-hidden="true" className="absolute inset-0 opacity-80">
                <div className="absolute -left-12 top-20 h-24 w-[130%] rotate-[23deg] rounded-full border-[17px] border-white/90" />
                <div className="absolute -left-10 top-64 h-24 w-[130%] -rotate-[22deg] rounded-full border-[14px] border-white/90" />
                <div className="absolute left-[28%] -top-16 h-[125%] w-20 rotate-[28deg] rounded-full border-[12px] border-white/90" />
                <div className="absolute right-[15%] -top-16 h-[125%] w-16 -rotate-[18deg] rounded-full border-[10px] border-white/90" />
                <div className="absolute left-8 top-8 h-20 w-24 rounded-[2rem] bg-[#c0ddcd]" />
                <div className="absolute bottom-10 right-5 h-28 w-32 rounded-[2rem] bg-[#c0ddcd]" />
                <div className="absolute bottom-28 left-10 h-16 w-24 rounded-[1.5rem] bg-[#c0ddcd]" />
              </div>
              <div className="absolute left-5 top-5 rounded-2xl bg-white/95 px-4 py-3 shadow-lg sm:left-7 sm:top-7">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-[#82918a]">{t.mapLabel}</p>
                <p className="mt-1 text-sm font-extrabold">{t.mapTitle}</p>
              </div>
              <div className="absolute left-[18%] top-[39%] grid h-14 w-14 place-items-center rounded-2xl bg-[#087b67] text-2xl shadow-xl ring-4 ring-white">🚕</div>
              <div className="absolute right-[17%] top-[57%] grid h-14 w-14 place-items-center rounded-2xl bg-white text-2xl shadow-xl ring-4 ring-white">🚘</div>
              <div className="absolute bottom-5 left-5 right-5 rounded-2xl bg-white/95 p-4 shadow-xl sm:bottom-7 sm:left-7 sm:right-7 sm:p-5">
                <p className="text-xs font-semibold text-[#82918a]">{t.mapSub}</p>
                <p className="mt-1 text-lg font-extrabold">{t.mapChoose}</p>
                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[#edf1ef] pt-4 text-center">
                  {t.steps.map((step, index) => <div key={step}><p className="text-lg font-black text-[#087b67]">0{index + 1}</p><p className="text-[10px] font-bold text-[#82918a]">{step}</p></div>)}
                </div>
              </div>
            </div>
          </div>
          <div className="absolute -right-2 top-[24%] hidden rounded-2xl bg-white px-4 py-3 shadow-xl sm:block"><p className="text-xs font-bold text-[#82918a]">{t.twoServices}</p><p className="mt-1 text-sm font-extrabold">Taxi + VTC</p></div>
        </div>
      </section>

      <section id="como-funciona" className="border-t border-[#e4ece7] bg-white px-5 py-16 sm:px-8 lg:py-20">
        <div className="mx-auto max-w-7xl">
          <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-[#087b67]">{t.sectionEyebrow}</p>
          <h2 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">{t.sectionTitle}</h2>
          <div className="mt-9 grid gap-5 md:grid-cols-3">
            {t.stepsTitle.map((title, index) => (
              <article key={title} className="rounded-3xl border border-[#e7eeeb] bg-[#fbfdfc] p-6">
                <span className="text-sm font-black text-[#087b67]">0{index + 1}</span>
                <h3 className="mt-5 text-lg font-extrabold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-[#718078]">{t.stepsText[index]}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <footer id="conductores" className="bg-[#102c27] px-5 py-10 text-white sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div><p className="text-lg font-black tracking-[0.16em]">TAXIYA</p><p className="mt-1 text-sm text-white/55">{t.footer}</p></div>
          <p className="text-sm text-white/60">{t.footerTag}</p>
          <p className="text-xs text-white/40">© TAXIYA</p>
        </div>
      </footer>
    </main>
  );
}
