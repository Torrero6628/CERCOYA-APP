"use client";

import { launchProvinces as spanishProvinces } from "@/lib/spanish-coverage";

import Link from "next/link";

import { useState, type FormEvent } from "react";
import { useTaxiyaLanguage } from "@/lib/use-taxiya-language";
import { useRouter } from "next/navigation";

type Role = "passenger" | "driver";
type Service = "taxi" | "vtc";
const words = {
  es: { title: "Únete a TAXIYA", subtitle: "Una cuenta para moverte o conducir por España.", passenger: "Pasajero", driver: "Conductor", name: "Nombre completo", phone: "Teléfono", email: "Correo electrónico", password: "Contraseña (mínimo 8 caracteres)", city: "Ciudad", service: "Tipo de servicio", taxi: "Taxi", vtc: "VTC", make: "Marca del vehículo", model: "Modelo", plate: "Matrícula", permit: "Referencia de licencia / autorización", serviceProvince: "Provincia donde está autorizada la licencia", submit: "Crear cuenta", back: "Volver al inicio", signIn: "Iniciar sesión", missing: "Completa todos los campos obligatorios.", config: "Falta configurar Supabase. Añade NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY en .env.local.", success: "Cuenta creada. Revisa tu correo para confirmar el registro.", signed: "Cuenta creada y vehículo enviado para verificación.", error: "No se pudo completar el registro.", cardLater: "Tu cuenta se ha creado, pero no se pudo abrir ahora la configuración de la tarjeta. Puedes continuar e iniciar sesión; podrás añadir la tarjeta más tarde." },
  en: { title: "Join TAXIYA", subtitle: "One account to ride or drive across Spain.", passenger: "Passenger", driver: "Driver", name: "Full name", phone: "Phone", email: "Email address", password: "Password (at least 8 characters)", city: "City", service: "Service type", taxi: "Taxi", vtc: "VTC", make: "Vehicle make", model: "Model", plate: "License plate", permit: "Licence / permit reference", serviceProvince: "Province covered by the vehicle permit", submit: "Create account", back: "Back to home", signIn: "Sign in", missing: "Please complete all required fields.", config: "Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local.", success: "Account created. Check your email to confirm registration.", signed: "Account created and vehicle submitted for verification.", error: "Registration could not be completed.", cardLater: "Your account was created, but card setup could not be opened now. You can continue and sign in; you can add a card later." },
  ru: { title: "Присоединяйся к TAXIYA", subtitle: "Один аккаунт для поездок и работы водителем по Испании.", passenger: "Пассажир", driver: "Водитель", name: "Имя и фамилия", phone: "Телефон", email: "Электронная почта", password: "Пароль (минимум 8 символов)", city: "Город", service: "Тип услуги", taxi: "Такси", vtc: "VTC", make: "Марка автомобиля", model: "Модель", plate: "Госномер", permit: "Номер лицензии / разрешения", serviceProvince: "Провинция действия лицензии", submit: "Создать аккаунт", back: "На главную", signIn: "Войти", missing: "Заполни обязательные поля.", config: "Supabase пока не настроен. Добавь NEXT_PUBLIC_SUPABASE_URL и NEXT_PUBLIC_SUPABASE_ANON_KEY в .env.local.", success: "Аккаунт создан. Проверь почту и подтверди регистрацию.", signed: "Аккаунт создан, автомобиль отправлен на проверку.", error: "Не удалось завершить регистрацию.", cardLater: "Аккаунт создан, но сейчас не удалось открыть добавление карты. Можешь продолжить и войти в аккаунт; карту добавишь позже." },
  fr: { title: "Rejoindre TAXIYA", subtitle: "Un compte pour voyager ou conduire partout en Espagne.", passenger: "Passager", driver: "Chauffeur", name: "Nom complet", phone: "Téléphone", email: "Adresse e-mail", password: "Mot de passe (8 caractères minimum)", city: "Ville", service: "Type de service", taxi: "Taxi", vtc: "VTC", make: "Marque du véhicule", model: "Modèle", plate: "Immatriculation", permit: "Référence de licence / autorisation", serviceProvince: "Province couverte par l’autorisation", submit: "Créer un compte", back: "Retour à l'accueil", signIn: "Se connecter", missing: "Veuillez remplir les champs obligatoires.", config: "Supabase n'est pas configuré. Ajoutez NEXT_PUBLIC_SUPABASE_URL et NEXT_PUBLIC_SUPABASE_ANON_KEY dans .env.local.", success: "Compte créé. Vérifiez votre e-mail pour confirmer l'inscription.", signed: "Compte créé et véhicule envoyé pour vérification.", error: "L'inscription n'a pas abouti.", cardLater: "Votre compte a été créé, mais la configuration de la carte est indisponible pour le moment. Vous pouvez continuer et vous connecter ; vous pourrez ajouter la carte plus tard." },
} as const;

export default function RegisterPage() {
  const router = useRouter();
  const [language, setLanguage] = useTaxiyaLanguage();
  const [role, setRole] = useState<Role>("passenger");
  const [service, setService] = useState<Service>("taxi");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const t = words[language];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setMessage("");
    const data = new FormData(event.currentTarget);
    const fullName = String(data.get("fullName") || "").trim();
    const phone = String(data.get("phone") || "").trim();
    const email = String(data.get("email") || "").trim();
    const password = String(data.get("password") || "");
    const city = String(data.get("city") || "").trim();
    const make = String(data.get("make") || "").trim();
    const model = String(data.get("model") || "").trim();
    const plate = String(data.get("plate") || "").trim().toUpperCase();
    const permit = String(data.get("permit") || "").trim();
    const serviceProvince = String(data.get("serviceProvince") || "").trim();

    if (!fullName || !email || password.length < 8 || !city || (role === "driver" && (!make || !model || !plate || !permit || !serviceProvince))) {
      setMessage(t.missing);
      return;
    }
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) {
      setMessage(t.config);
      return;
    }

    setBusy(true);
    try {
      const response = await fetch(url + "/auth/v1/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: key },
        body: JSON.stringify({
          email, password,
          data: { role, full_name: fullName, phone, city, service_type: role === "driver" ? service : null, vehicle_make: role === "driver" ? make : null, vehicle_model: role === "driver" ? model : null, plate_number: role === "driver" ? plate : null, permit_reference: role === "driver" ? permit : null, service_province: role === "driver" ? serviceProvince : null },
        }),
      });
      const result = await response.json().catch(() => ({})) as {
        msg?: string;
        message?: string;
        error_description?: string;
        error?: string;
        code?: string;
        details?: string;
        hint?: string;
        access_token?: string;
        refresh_token?: string;
        user?: { id?: string; [key: string]: unknown };
        expires_at?: number;
      };
      if (!response.ok) {
        const diagnostic = [
          result.msg,
          result.message,
          result.error_description,
          result.error,
          result.code,
          result.details,
          result.hint,
        ].filter((value): value is string => typeof value === "string" && value.trim().length > 0);
        const uniqueDiagnostic = [...new Set(diagnostic)];
        const reason = uniqueDiagnostic.length > 0 ? uniqueDiagnostic.join(" · ") : t.error;
        throw new Error(`${reason} (HTTP ${response.status})`);
      }

      if (result.access_token && result.user?.id) {
        localStorage.setItem("taxiya_session", JSON.stringify({ access_token: result.access_token, refresh_token: result.refresh_token, user_id: result.user.id, expires_at: result.expires_at }));
        if (role === "passenger") {
          try {
            const card = await fetch("/api/stripe/setup-card", {
              method: "POST",
              headers: { Authorization: "Bearer " + result.access_token },
            });
            const cardResult = await card.json().catch(() => ({})) as { url?: string; card_ready?: boolean; error?: string };
            if (card.ok && cardResult.url) {
              window.location.assign(cardResult.url);
              return;
            }
            if (card.ok && cardResult.card_ready) {
              router.push("/");
              return;
            }
          } catch {
            // Account creation has already succeeded; card setup must not undo registration.
          }
          setMessage(t.cardLater);
          return;
        }
        router.push(role === "driver" ? "/driver" : "/");
        return;
      }
      setMessage(role === "driver" ? t.signed : t.success);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t.error);
    } finally {
      setBusy(false);
    }
  }

  const field = "w-full rounded-xl border border-[#E5E5E5] bg-white px-4 py-3.5 text-sm outline-none transition focus:border-[#AA151B] focus:ring-4 focus:ring-[#AA151B]/10";
  return (
    <main className="min-h-screen bg-white px-5 py-8 text-[#28191A] sm:py-14">
      <div className="mx-auto max-w-xl">
        <div className="mb-6 flex items-center justify-between">
          <Link href="/" className="text-lg font-black tracking-[0.17em] text-[#AA151B]">TAXIYA</Link>
          <div className="flex gap-1 rounded-full border border-[#E5E5E5] bg-white p-1">
            {(["es", "en", "ru", "fr"] as const).map((code) => <button key={code} type="button" onClick={() => setLanguage(code)} className={`rounded-full px-3 py-2 text-xs font-extrabold uppercase ${language === code ? "bg-[#AA151B] text-white" : "text-[#625B5B]"}`}>{code}</button>)}
          </div>
        </div>
        <section className="rounded-[2rem] border border-[#E5E5E5] bg-white p-6 shadow-[0_24px_70px_-35px_rgba(135,15,22,0.16)] sm:p-9">
          <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#AA151B]">TAXIYA · España</p>
          <h1 className="mt-3 text-3xl font-black tracking-tight">{t.title}</h1>
          <p className="mt-2 text-sm leading-6 text-[#625B5B]">{t.subtitle}</p>
          <div className="mt-7 grid grid-cols-2 gap-2 rounded-2xl bg-[#F1BF00] p-1.5">
            {(["passenger", "driver"] as const).map((item) => <button key={item} type="button" onClick={() => { setRole(item); setMessage(""); }} className={`rounded-xl px-3 py-3 text-sm font-bold ${role === item ? "bg-[#AA151B] text-white shadow" : "text-[#625B5B]"}`}>{item === "passenger" ? t.passenger : t.driver}</button>)}
          </div>
          <form onSubmit={submit} className="mt-6 space-y-4">
            <label className="block text-sm font-bold">{t.name}<input className={field + " mt-2"} name="fullName" autoComplete="name" required /></label>
            <label className="block text-sm font-bold">{t.phone}<input className={field + " mt-2"} name="phone" type="tel" autoComplete="tel" /></label>
            <label className="block text-sm font-bold">{t.email}<input className={field + " mt-2"} name="email" type="email" autoComplete="email" required /></label>
            <label className="block text-sm font-bold">{t.password}<input className={field + " mt-2"} name="password" type="password" minLength={8} autoComplete="new-password" required /></label>
            <label className="block text-sm font-bold">{t.city}<input className={field + " mt-2"} name="city" autoComplete="address-level2" required /></label>
            {role === "driver" && <>
              <div className="border-t border-[#E5E5E5] pt-4">
                <p className="mb-3 text-sm font-extrabold">{t.service}</p>
                <div className="grid grid-cols-2 gap-2">
                  {(["taxi", "vtc"] as const).map((item) => <button key={item} type="button" onClick={() => setService(item)} className={`rounded-xl border px-4 py-3 text-sm font-bold ${service === item ? "border-[#AA151B] bg-[#F1BF00] text-[#AA151B]" : "border-[#E5E5E5]"}`}>{item === "taxi" ? t.taxi : t.vtc}</button>)}
                </div>
              </div>
              <label className="block text-sm font-bold">{t.make}<input className={field + " mt-2"} name="make" required /></label>
              <label className="block text-sm font-bold">{t.model}<input className={field + " mt-2"} name="model" required /></label>
              <label className="block text-sm font-bold">{t.plate}<input className={field + " mt-2 uppercase"} name="plate" required /></label>
              <label className="block text-sm font-bold">{t.permit}<input className={field + " mt-2"} name="permit" required /></label>
              <label className="block text-sm font-bold">{t.serviceProvince}<select className={field + " mt-2"} name="serviceProvince" autoComplete="address-level1" required defaultValue=""><option value="" disabled>—</option>{spanishProvinces.map((province) => <option key={province} value={province}>{province}</option>)}</select></label>
            </>}
            <button disabled={busy} type="submit" className="w-full rounded-xl bg-[#AA151B] px-5 py-4 font-extrabold text-white transition hover:bg-[#870F16] disabled:cursor-wait disabled:opacity-60">{busy ? "…" : t.submit} →</button>
            {message && <p role="status" className="rounded-xl bg-[#F1BF00] p-4 text-sm leading-6 text-[#870F16]">{message}</p>}
          </form>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3"><Link href="/" className="text-sm font-bold text-[#AA151B] hover:underline">← {t.back}</Link><Link href="/login" className="text-sm font-bold text-[#AA151B] hover:underline">{t.signIn}</Link></div>
        </section>
      </div>
    </main>
  );
}
