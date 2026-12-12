"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { getTaxiyaSession } from "@/lib/taxiya-session";

type Vehicle = { id: string; service_type: string; make: string; model: string; plate_number: string; service_province: string; verification_status: string };
type Device = { id: string; vehicle_id: string; provider: string; device_id: string; is_active: boolean; active_trip_id: string | null; created_at: string };

export default function AdminTaximetersPage() {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [vehicleId, setVehicleId] = useState("");
  const [provider, setProvider] = useState("other");
  const [deviceId, setDeviceId] = useState("");
  const [secret, setSecret] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const session = await getTaxiyaSession();
    if (!session) { setMessage("Inicia sesión con la cuenta administradora."); setLoading(false); return; }
    try {
      const response = await fetch("/api/admin/taximeter-devices", { headers: { Authorization: "Bearer " + session.access_token }, cache: "no-store" });
      const result = await response.json() as { vehicles?: Vehicle[]; devices?: Device[]; error?: string };
      if (!response.ok) throw new Error(result.error || "No se pudieron cargar los taxímetros.");
      const nextVehicles = result.vehicles || [];
      setVehicles(nextVehicles);
      setDevices(result.devices || []);
      setVehicleId((current) => current || nextVehicles[0]?.id || "");
      setMessage("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Error al cargar los taxímetros.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => { void load(); });
    return () => window.cancelAnimationFrame(frame);
  }, [load]);

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const session = await getTaxiyaSession();
    if (!session) { setMessage("Inicia sesión con la cuenta administradora."); return; }
    setBusy(true);
    setSecret("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/taximeter-devices", {
        method: "POST",
        headers: { Authorization: "Bearer " + session.access_token, "Content-Type": "application/json" },
        body: JSON.stringify({ action: "register", vehicle_id: vehicleId, provider, device_id: deviceId.trim() }),
      });
      const result = await response.json() as { webhook_secret?: string; error?: string };
      if (!response.ok) throw new Error(result.error || "No se pudo registrar el taxímetro.");
      setSecret(result.webhook_secret || "");
      setDeviceId("");
      await load();
      setMessage("Taxímetro registrado. Copia el secreto ahora; no volverá a mostrarse.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No se pudo registrar el taxímetro.");
    } finally {
      setBusy(false);
    }
  }

  async function disable(id: string) {
    const session = await getTaxiyaSession();
    if (!session) { setMessage("Inicia sesión con la cuenta administradora."); return; }
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/taximeter-devices", {
        method: "POST",
        headers: { Authorization: "Bearer " + session.access_token, "Content-Type": "application/json" },
        body: JSON.stringify({ action: "disable", device_id: id }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "No se pudo desactivar el dispositivo.");
      await load();
      setMessage("Dispositivo desactivado.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No se pudo desactivar el dispositivo.");
    } finally {
      setBusy(false);
    }
  }

  async function copySecret() {
    if (!secret) return;
    try {
      await navigator.clipboard.writeText(secret);
      setMessage("Secreto copiado. Guárdalo de forma segura en el gateway.");
    } catch {
      setMessage("Selecciona y copia manualmente el secreto.");
    }
  }

  return (
    <main className="min-h-screen bg-[#FFFBF2] px-5 py-8 text-[#28191A] sm:py-14">
      <section className="mx-auto max-w-5xl rounded-[2rem] border border-[#F2E7E3] bg-white p-6 shadow-[0_24px_70px_-35px_rgba(13,54,46,0.28)] sm:p-9">
        <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <Link href="/admin/verification" className="text-lg font-black tracking-[0.17em] text-[#AA151B]">TAXIYA · ADMIN</Link>
          <button type="button" onClick={() => void load()} disabled={loading} className="rounded-xl border border-[#E8D9D4] px-4 py-2 text-sm font-bold text-[#AA151B]">Actualizar</button>
        </header>
        <h1 className="text-3xl font-black tracking-tight">Registro de taxímetros</h1>
        <p className="mt-2 text-sm leading-6 text-[#64766f]">Solo se pueden asociar dispositivos a vehículos Taxi aprobados. El secreto se genera una sola vez.</p>
        {message && <p role="status" className="mt-5 rounded-xl bg-[#FFF4C2] p-4 text-sm text-[#870F16]">{message}</p>}
        {secret && <div className="mt-5 rounded-2xl border border-[#AA151B] p-5">
          <p className="text-sm font-extrabold text-[#AA151B]">Secreto de webhook · copiar ahora</p>
          <code className="mt-3 block break-all rounded-lg bg-[#FFFCF5] p-3 text-xs">{secret}</code>
          <button type="button" onClick={() => void copySecret()} className="mt-3 rounded-xl bg-[#AA151B] px-4 py-2.5 text-sm font-bold text-white">Copiar secreto</button>
        </div>}
        <form onSubmit={register} className="mt-7 grid gap-4 rounded-2xl border border-[#E8D9D4] p-5 md:grid-cols-2">
          <label className="text-sm font-bold">Vehículo Taxi aprobado
            <select value={vehicleId} onChange={(event) => setVehicleId(event.target.value)} required className="mt-2 w-full rounded-xl border border-[#E8D9D4] bg-white px-4 py-3">
              {vehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.make} {vehicle.model} · {vehicle.plate_number} · {vehicle.service_province}</option>)}
            </select>
          </label>
          <label className="text-sm font-bold">Fabricante / gateway
            <select value={provider} onChange={(event) => setProvider(event.target.value)} className="mt-2 w-full rounded-xl border border-[#E8D9D4] bg-white px-4 py-3">
              <option value="spartan_titan">SPARTAN TITAN</option>
              <option value="taxitronic">Taxitronic</option>
              <option value="hale">HALE</option>
              <option value="other">Otro gateway compatible</option>
            </select>
          </label>
          <label className="text-sm font-bold md:col-span-2">Identificador único del dispositivo
            <input value={deviceId} onChange={(event) => setDeviceId(event.target.value)} minLength={3} maxLength={160} required className="mt-2 w-full rounded-xl border border-[#E8D9D4] bg-white px-4 py-3" placeholder="ID del fabricante o del gateway" />
          </label>
          <button type="submit" disabled={busy || vehicles.length === 0} className="rounded-xl bg-[#AA151B] px-5 py-3 font-extrabold text-white disabled:opacity-50 md:col-span-2">{busy ? "Guardando…" : "Registrar dispositivo y generar secreto"}</button>
        </form>
        <div className="mt-8 rounded-2xl bg-[#FFFCF5] p-5">
          <h2 className="font-extrabold">Contrato de webhook TAXIYA</h2>
          <p className="mt-2 text-xs leading-5 text-[#64766f]">El gateway debe enviar X-TAXIYA-Device-Id, X-TAXIYA-Timestamp (Unix seconds) y X-TAXIYA-Signature (HMAC-SHA256 hexadecimal). La firma HMAC-SHA256 se calcula con el secreto, el timestamp Unix y el cuerpo HTTP original, unidos por un punto. El endpoint es /api/taximeter/webhook.</p>
          <p className="mt-2 text-xs leading-5 text-[#870F16]">Registrar un dispositivo no conecta físicamente el taxímetro. La compatibilidad y la transmisión real deben probarse con el fabricante o instalador autorizado, sin alterar la homologación ni los precintos.</p>
        </div>
        <div className="mt-8 border-t border-[#F2E7E3] pt-6">
          <h2 className="text-lg font-extrabold">Dispositivos registrados ({devices.length})</h2>
          {loading ? <p className="mt-3 text-sm">Cargando…</p> : devices.length === 0 ? <p className="mt-3 text-sm text-[#64766f]">Todavía no hay dispositivos.</p> : <div className="mt-4 space-y-3">
            {devices.map((device) => {
              const vehicle = vehicles.find((item) => item.id === device.vehicle_id);
              return <article key={device.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E8D9D4] p-4">
                <div>
                  <p className="text-sm font-bold">{device.provider.toUpperCase()} · {device.device_id}</p>
                  <p className="mt-1 text-xs text-[#64766f]">{vehicle ? vehicle.make + " " + vehicle.model + " · " + vehicle.plate_number : "Vehículo " + device.vehicle_id}</p>
                  <p className="mt-1 text-xs text-[#64766f]">{device.is_active ? "Activo" : "Desactivado"}{device.active_trip_id ? " · En viaje activo" : ""}</p>
                </div>
                {device.is_active && <button type="button" disabled={busy || Boolean(device.active_trip_id)} onClick={() => void disable(device.id)} className="rounded-lg border border-[#AA151B] px-3 py-2 text-xs font-bold text-[#AA151B] disabled:opacity-40">Desactivar</button>}
              </article>;
            })}
          </div>}
        </div>
      </section>
    </main>
  );
}
