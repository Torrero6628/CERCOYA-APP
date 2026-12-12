"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { getTaxiyaSession } from "@/lib/taxiya-session";

type Payment = {
  trip_id: string;
  passenger_id: string;
  driver_id: string | null;
  amount_cents: number;
  currency: string;
  payment_status: string;
  paid_at: string | null;
  refunded_amount_cents: number;
};

export default function AdminPaymentsPage() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [reason, setReason] = useState("requested_by_customer");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const session = await getTaxiyaSession();
    if (!session) { setMessage("Inicia sesión con la cuenta administradora."); setLoading(false); return; }
    try {
      const response = await fetch("/api/admin/refunds", { headers: { Authorization: "Bearer " + session.access_token }, cache: "no-store" });
      const result = await response.json() as { payments?: Payment[]; error?: string };
      if (!response.ok) throw new Error(result.error || "No se pudieron cargar los pagos.");
      setPayments(result.payments || []);
      setMessage("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Error al cargar los pagos.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => { void load(); });
    return () => window.cancelAnimationFrame(frame);
  }, [load]);

  async function refund(payment: Payment) {
    if (!window.confirm("¿Confirmas el reembolso completo de " + (payment.amount_cents / 100).toFixed(2) + " €? Se revertirá también la transferencia al conductor y la comisión de plataforma.")) return;
    const session = await getTaxiyaSession();
    if (!session) { setMessage("Inicia sesión con la cuenta administradora."); return; }
    setBusy(payment.trip_id);
    setMessage("");
    try {
      const response = await fetch("/api/admin/refunds", {
        method: "POST",
        headers: { Authorization: "Bearer " + session.access_token, "Content-Type": "application/json" },
        body: JSON.stringify({ trip_id: payment.trip_id, reason }),
      });
      const result = await response.json() as { refunded?: boolean; status?: string; error?: string };
      if (!response.ok) throw new Error(result.error || "No se pudo completar el reembolso.");
      setMessage(result.refunded ? "Reembolso completado y registrado." : "Stripe ha recibido la solicitud. Estado: " + (result.status || "pendiente") + ".");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No se pudo completar el reembolso.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <main className="min-h-screen bg-[#FFFBF2] px-5 py-8 text-[#28191A] sm:py-14">
      <section className="mx-auto max-w-5xl rounded-[2rem] border border-[#F2E7E3] bg-white p-6 shadow-[0_24px_70px_-35px_rgba(13,54,46,0.28)] sm:p-9">
        <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <Link href="/admin/verification" className="text-lg font-black tracking-[0.17em] text-[#AA151B]">TAXIYA · ADMIN</Link>
          <button type="button" onClick={() => void load()} disabled={loading} className="rounded-xl border border-[#E8D9D4] px-4 py-2 text-sm font-bold text-[#AA151B]">Actualizar</button>
        </header>
        <h1 className="text-3xl font-black tracking-tight">Pagos y reembolsos</h1>
        <p className="mt-2 text-sm leading-6 text-[#64766f]">Solo reembolsos completos. El proceso devuelve el dinero al pasajero, revierte la transferencia al conductor y devuelve proporcionalmente la comisión de TAXIYA.</p>
        <label className="mt-5 block max-w-sm text-sm font-bold">Motivo del reembolso
          <select value={reason} onChange={(event) => setReason(event.target.value)} className="mt-2 w-full rounded-xl border border-[#E8D9D4] bg-white px-4 py-3">
            <option value="requested_by_customer">Solicitado por el cliente</option>
            <option value="duplicate">Pago duplicado</option>
            <option value="fraudulent">Fraude</option>
          </select>
        </label>
        {message && <p role="status" className="mt-5 rounded-xl bg-[#FFF4C2] p-4 text-sm text-[#870F16]">{message}</p>}
        {loading ? <p className="mt-7 text-sm">Cargando pagos…</p> : payments.length === 0 ? <p className="mt-7 rounded-xl border border-[#E8D9D4] p-5 text-sm">No hay pagos pendientes de reembolso completo.</p> : <div className="mt-7 space-y-3">
          {payments.map((payment) => <article key={payment.trip_id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E8D9D4] p-4">
            <div className="min-w-0">
              <p className="text-lg font-black">{(payment.amount_cents / 100).toFixed(2)} €</p>
              <p className="mt-1 break-all text-xs text-[#64766f]">Viaje: {payment.trip_id}</p>
              <p className="mt-1 text-xs text-[#8B7774]">Pagado: {payment.paid_at ? new Date(payment.paid_at).toLocaleString("es-ES") : "—"}</p>
            </div>
            <button type="button" disabled={busy === payment.trip_id} onClick={() => void refund(payment)} className="rounded-xl bg-[#AA151B] px-4 py-3 text-sm font-extrabold text-white disabled:opacity-50">{busy === payment.trip_id ? "Procesando…" : "Reembolsar completo"}</button>
          </article>)}
        </div>}
      </section>
    </main>
  );
}
