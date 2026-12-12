"use client";

import { useState, type FormEvent } from "react";

export default function BetaAccessPage() {
  const [accessKey, setAccessKey] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/beta-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ access_key: accessKey }),
        cache: "no-store",
      });
      const result = await response.json() as { error?: string; success?: boolean };
      if (!response.ok || !result.success) {
        setMessage(result.error || "Access could not be confirmed.");
        return;
      }
      window.location.replace("/");
    } catch {
      setMessage("Connection error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#FFFBF2] px-5 py-10 text-[#28191A]">
      <section className="w-full max-w-md rounded-[2rem] border border-[#F2E7E3] bg-white p-8 shadow-xl">
        <div className="mb-6 h-2 overflow-hidden rounded-full bg-[#F5D76E]">
          <div className="h-full w-1/3 bg-[#AA151B]" />
        </div>
        <p className="text-xs font-black uppercase tracking-[0.2em] text-[#AA151B]">TAXIYA · España</p>
        <h1 className="mt-3 text-3xl font-black">Closed testing</h1>
        <p className="mt-3 text-sm leading-6 text-[#6F5C59]">
          This TAXIYA build is private. Access is limited to invited testers.
        </p>
        <form onSubmit={submit} className="mt-7 space-y-4">
          <label className="block text-sm font-bold" htmlFor="access-key">Tester access key</label>
          <input
            id="access-key"
            type="password"
            autoComplete="current-password"
            value={accessKey}
            onChange={(event) => setAccessKey(event.target.value)}
            required
            className="w-full rounded-xl border border-[#E8D9D4] bg-white px-4 py-3.5 text-sm outline-none focus:border-[#AA151B] focus:ring-4 focus:ring-[#AA151B]/10"
          />
          <button
            disabled={busy || accessKey.length === 0}
            className="w-full rounded-xl bg-[#AA151B] px-5 py-4 font-extrabold text-white disabled:opacity-60"
            type="submit"
          >
            {busy ? "Checking…" : "Enter private test"}
          </button>
          {message && <p role="alert" className="rounded-xl bg-[#FFF4C2] p-3 text-sm text-[#870F16]">{message}</p>}
        </form>
      </section>
    </main>
  );
}
