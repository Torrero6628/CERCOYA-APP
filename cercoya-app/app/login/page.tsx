"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { useRef, useState, type FormEvent } from "react";
import { useTaxiyaLanguage } from "@/lib/use-taxiya-language";

const messages = {
  es: { title: "Inicia sesión", email: "Correo electrónico", password: "Contraseña", submit: "Entrar", back: "Volver a TAXIYA", missing: "Introduce tu correo y contraseña.", error: "No se pudo iniciar sesión.", success: "Sesión iniciada. Ya puedes solicitar un viaje.", cardLater: "Has iniciado sesión, pero ahora no se pudo abrir la configuración de la tarjeta. Puedes añadirla más tarde." },
  en: { title: "Sign in", email: "Email address", password: "Password", submit: "Sign in", back: "Back to TAXIYA", missing: "Enter your email and password.", error: "Could not sign in.", success: "Signed in. You can now request a ride.", cardLater: "You are signed in, but card setup could not be opened now. You can add your card later." },
  ru: { title: "Вход в аккаунт", email: "Электронная почта", password: "Пароль", submit: "Войти", back: "На главную TAXIYA", missing: "Введи почту и пароль.", error: "Не удалось войти.", success: "Вход выполнен. Теперь можно заказать поездку.", cardLater: "Вход выполнен, но сейчас не удалось открыть настройку карты. Её можно добавить позже." },
  fr: { title: "Connexion", email: "Adresse e-mail", password: "Mot de passe", submit: "Se connecter", back: "Retour à TAXIYA", missing: "Saisissez votre e-mail et votre mot de passe.", error: "Connexion impossible.", success: "Connexion réussie. Vous pouvez demander un trajet.", cardLater: "Vous êtes connecté, mais la configuration de la carte est indisponible pour le moment. Vous pourrez l’ajouter plus tard." },
} as const;

export default function LoginPage() {
  const router = useRouter();
  const [language, setLanguage] = useTaxiyaLanguage();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const t = messages[language];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    setMessage("");
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") || "").trim();
    const password = String(data.get("password") || "");
    if (!email || !password) { setMessage(t.missing); return; }
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) { setMessage(language === "ru" ? "Supabase не настроен." : language === "fr" ? "Supabase n’est pas configuré." : language === "en" ? "Supabase is not configured." : "Supabase no está configurado."); return; }

    submitting.current = true;
    setBusy(true);
    try {
      const response = await fetch(url + "/auth/v1/token?grant_type=password", {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: key },
        body: JSON.stringify({ email, password }),
      });
      const result = await response.json();
      if (!response.ok || !result.access_token || !result.user?.id) {
        throw new Error(result.msg || result.message || result.error_description || t.error);
      }
      localStorage.setItem("taxiya_session", JSON.stringify({
        access_token: result.access_token,
        refresh_token: result.refresh_token,
        user_id: result.user.id,
        expires_at: result.expires_at,
      }));
      const cardResponse = await fetch("/api/stripe/setup-card", {
        method: "POST",
        headers: { Authorization: "Bearer " + result.access_token },
      });
      if (cardResponse.ok) {
        const cardResult = await cardResponse.json() as { url?: string };
        if (cardResult.url) {
          window.location.assign(cardResult.url);
          return;
        }
      } else if (cardResponse.status !== 403) {
        setMessage(t.cardLater);
        return;
      }
      setMessage(t.success);
      router.push("/");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t.error);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  const field = "w-full rounded-xl border border-[#E5E5E5] bg-white px-4 py-3.5 text-sm outline-none transition focus:border-[#AA151B] focus:ring-4 focus:ring-[#AA151B]/10";
  return (
    <main className="min-h-screen bg-white px-5 py-10 text-[#28191A] sm:py-16">
      <section className="mx-auto max-w-md rounded-[2rem] border border-[#E5E5E5] bg-white p-7 shadow-[0_24px_70px_-35px_rgba(135,15,22,0.16)] sm:p-9">
        <div className="mb-7 flex items-center justify-between">
          <Link href="/" className="text-lg font-black tracking-[0.17em] text-[#AA151B]">TAXIYA</Link>
          <div className="flex gap-1 rounded-full border border-[#E5E5E5] bg-white p-1">
            {(["es", "en", "ru", "fr"] as const).map((code) => <button key={code} type="button" onClick={() => setLanguage(code)} className={`rounded-full px-3 py-2 text-xs font-extrabold uppercase ${language === code ? "bg-[#AA151B] text-white" : "text-[#625B5B]"}`}>{code}</button>)}
          </div>
        </div>
        <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#AA151B]">TAXIYA · España</p>
        <h1 className="mt-3 text-3xl font-black tracking-tight">{t.title}</h1>
        <form onSubmit={submit} className="mt-7 space-y-4">
          <label className="block text-sm font-bold">{t.email}<input className={field + " mt-2"} name="email" type="email" autoComplete="email" required /></label>
          <label className="block text-sm font-bold">{t.password}<input className={field + " mt-2"} name="password" type="password" autoComplete="current-password" required /></label>
          <button disabled={busy} type="submit" className="w-full rounded-xl bg-[#AA151B] px-5 py-4 font-extrabold text-white transition hover:bg-[#870F16] disabled:opacity-60">{busy ? "…" : t.submit} →</button>
          {message && <p role="status" className="rounded-xl bg-[#F1BF00] p-4 text-sm leading-6 text-[#870F16]">{message}</p>}
        </form>
        <Link href="/" className="mt-6 inline-block text-sm font-bold text-[#AA151B] hover:underline">← {t.back}</Link>
      </section>
    </main>
  );
}
