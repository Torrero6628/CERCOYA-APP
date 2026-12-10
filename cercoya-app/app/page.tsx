"use client";

import { useState, type FormEvent } from "react";

type Service = "taxi" | "vtc";
type Tab = "ride" | "driver";

export default function Home() {
  const [tab, setTab] = useState<Tab>("ride");
  const [service, setService] = useState<Service>("taxi");
  const [pickup, setPickup] = useState("");
  const [destination, setDestination] = useState("");
  const [notice, setNotice] = useState("");

  function requestRide(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pickup.trim() || !destination.trim()) {
      setNotice("Completa el punto de recogida y el destino.");
      return;
    }
    setNotice("¡Perfecto! Tu solicitud está preparada. La conexión con conductores y los precios se activará al conectar el backend.");
  }

  return (
    <main className="min-h-screen bg-[#f5f8f6] text-[#172a25]">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
        <a href="#" className="flex items-center gap-3" aria-label="Inicio de CERCOYA">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#087b67] text-2xl font-black text-white">C</span>
          <span className="text-xl font-black tracking-[0.17em]">CERCOYA</span>
        </a>
        <nav className="hidden gap-8 text-sm font-semibold text-[#61736c] md:flex">
          <a href="#como-funciona" className="hover:text-[#087b67]">Cómo funciona</a>
          <a href="#conductores" className="hover:text-[#087b67]">Conductores</a>
        </nav>
        <button onClick={() => { setTab(tab === "ride" ? "driver" : "ride"); setNotice(""); }} className="rounded-full border border-[#dbe7e1] bg-white px-4 py-2.5 text-sm font-bold hover:border-[#087b67]">
          {tab === "ride" ? "Soy conductor" : "Soy pasajero"}
        </button>
      </header>

      <section className="mx-auto grid max-w-7xl items-center gap-12 px-5 pb-20 pt-9 sm:px-8 lg:grid-cols-2 lg:gap-16 lg:pb-28 lg:pt-16">
        <div>
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#cce6dc] bg-white px-4 py-2 text-xs font-extrabold uppercase tracking-[0.14em] text-[#087b67]">
            <span className="h-2 w-2 rounded-full bg-[#21a77d]" /> Movilidad inteligente en España
          </div>
          <h1 className="max-w-2xl text-5xl font-black leading-[1.04] tracking-[-0.055em] sm:text-6xl lg:text-7xl">
            Tu camino.<br /><span className="text-[#087b67]">A tu manera.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-[#64766f]">
            Encuentra un taxi o un VTC cuando lo necesites. Conectamos pasajeros y conductores para que moverse por España sea más sencillo.
          </p>

          <div className="mt-9 max-w-xl rounded-[2rem] border border-[#e2ebe6] bg-white p-5 shadow-[0_24px_70px_-35px_rgba(13,54,46,0.28)] sm:p-7">
            <div className="mb-6 flex rounded-2xl bg-[#f0f5f2] p-1.5">
              <button onClick={() => { setTab("ride"); setNotice(""); }} className={`flex-1 rounded-xl px-3 py-3 text-sm font-bold transition ${tab === "ride" ? "bg-[#087b67] text-white shadow" : "text-[#64766f]"}`}>Necesito un viaje</button>
              <button onClick={() => { setTab("driver"); setNotice(""); }} className={`flex-1 rounded-xl px-3 py-3 text-sm font-bold transition ${tab === "driver" ? "bg-[#087b67] text-white shadow" : "text-[#64766f]"}`}>Quiero conducir</button>
            </div>

            {tab === "ride" ? (
              <form onSubmit={requestRide}>
                <p className="mb-3 text-xs font-extrabold uppercase tracking-[0.13em] text-[#82918a]">Selecciona el servicio</p>
                <div className="mb-5 grid grid-cols-2 gap-3">
                  <button type="button" onClick={() => { setService("taxi"); setNotice(""); }} className={`rounded-2xl border p-4 text-left transition ${service === "taxi" ? "border-[#087b67] bg-[#edf8f3] ring-1 ring-[#087b67]" : "border-[#e2ebe6] hover:border-[#a7c8ba]"}`}>
                    <span className="text-2xl">🚕</span><span className="mt-2 block font-extrabold">Taxi</span><span className="mt-1 block text-xs text-[#82918a]">Servicio de taxi</span>
                  </button>
                  <button type="button" onClick={() => { setService("vtc"); setNotice(""); }} className={`rounded-2xl border p-4 text-left transition ${service === "vtc" ? "border-[#087b67] bg-[#edf8f3] ring-1 ring-[#087b67]" : "border-[#e2ebe6] hover:border-[#a7c8ba]"}`}>
                    <span className="text-2xl">🚘</span><span className="mt-2 block font-extrabold">VTC</span><span className="mt-1 block text-xs text-[#82918a]">Vehículo con conductor</span>
                  </button>
                </div>
                <label htmlFor="pickup" className="mb-2 block text-sm font-bold">Punto de recogida</label>
                <input id="pickup" value={pickup} onChange={(e) => { setPickup(e.target.value); setNotice(""); }} placeholder="¿Dónde te recogemos?" className="mb-4 w-full rounded-xl border border-[#dce7e1] bg-[#fbfdfc] px-4 py-3.5 text-sm outline-none focus:border-[#087b67] focus:ring-4 focus:ring-[#087b67]/10" />
                <label htmlFor="destination" className="mb-2 block text-sm font-bold">Destino</label>
                <input id="destination" value={destination} onChange={(e) => { setDestination(e.target.value); setNotice(""); }} placeholder="¿A dónde vamos?" className="w-full rounded-xl border border-[#dce7e1] bg-[#fbfdfc] px-4 py-3.5 text-sm outline-none focus:border-[#087b67] focus:ring-4 focus:ring-[#087b67]/10" />
                <button type="submit" className="mt-5 w-full rounded-xl bg-[#087b67] px-5 py-4 font-extrabold text-white shadow-lg shadow-emerald-900/15 transition hover:-translate-y-0.5 hover:bg-[#066653]">Buscar vehículo <span aria-hidden="true">→</span></button>
                {notice && <p role="status" className="mt-4 rounded-xl bg-[#edf8f3] p-3 text-sm leading-6 text-[#176b59]">{notice}</p>}
              </form>
            ) : (
              <div>
                <div className="rounded-2xl bg-[#f0f7f3] p-5">
                  <p className="text-lg font-extrabold">Conduce con CERCOYA</p>
                  <p className="mt-2 text-sm leading-6 text-[#64766f]">Registra tu vehículo, indica cuándo estás disponible y recibe solicitudes de viaje. Taxi y VTC tendrán verificaciones de permisos separadas.</p>
                </div>
                <a href="mailto:conductores@cercoya.es?subject=Quiero%20conducir%20con%20CERCOYA" className="mt-5 block rounded-xl bg-[#087b67] px-5 py-4 text-center font-extrabold text-white hover:bg-[#066653]">Quiero información →</a>
                <p className="mt-3 text-center text-xs text-[#82918a]">El registro completo de conductores se activará en la siguiente fase.</p>
              </div>
            )}
          </div>
          <div className="mt-7 flex flex-wrap gap-x-6 gap-y-3 text-sm font-semibold text-[#64766f]">
            <span>✓ Taxi y VTC</span><span>✓ Conductores verificados</span><span>✓ Toda España</span>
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
                <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-[#82918a]">CERCOYA · España</p>
                <p className="mt-1 text-sm font-extrabold">Tu movilidad, conectada</p>
              </div>
              <div className="absolute left-[18%] top-[39%] grid h-14 w-14 place-items-center rounded-2xl bg-[#087b67] text-2xl shadow-xl ring-4 ring-white">🚕</div>
              <div className="absolute right-[17%] top-[57%] grid h-14 w-14 place-items-center rounded-2xl bg-white text-2xl shadow-xl ring-4 ring-white">🚘</div>
              <div className="absolute bottom-5 left-5 right-5 rounded-2xl bg-white/95 p-4 shadow-xl sm:bottom-7 sm:left-7 sm:right-7 sm:p-5">
                <p className="text-xs font-semibold text-[#82918a]">Una plataforma. Dos servicios.</p>
                <p className="mt-1 text-lg font-extrabold">Elige cómo quieres viajar.</p>
                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[#edf1ef] pt-4 text-center">
                  <div><p className="text-lg font-black text-[#087b67]">01</p><p className="text-[10px] font-bold text-[#82918a]">PIDE</p></div>
                  <div><p className="text-lg font-black text-[#087b67]">02</p><p className="text-[10px] font-bold text-[#82918a]">ELIGE</p></div>
                  <div><p className="text-lg font-black text-[#087b67]">03</p><p className="text-[10px] font-bold text-[#82918a]">VIAJA</p></div>
                </div>
              </div>
            </div>
          </div>
          <div className="absolute -right-2 top-[24%] hidden rounded-2xl bg-white px-4 py-3 shadow-xl sm:block"><p className="text-xs font-bold text-[#82918a]">Dos servicios</p><p className="mt-1 text-sm font-extrabold">Taxi + VTC</p></div>
        </div>
      </section>

      <section id="como-funciona" className="border-t border-[#e4ece7] bg-white px-5 py-16 sm:px-8 lg:py-20">
        <div className="mx-auto max-w-7xl">
          <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-[#087b67]">Sencillo desde el primer momento</p>
          <h2 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">Así funciona CERCOYA</h2>
          <div className="mt-9 grid gap-5 md:grid-cols-3">
            {[
              ["01", "Indica tu destino", "Dinos dónde estás y a dónde quieres ir."],
              ["02", "Encuentra tu vehículo", "Conectaremos tu solicitud con las opciones disponibles."],
              ["03", "Disfruta del viaje", "Viaja con conductores y vehículos verificados."],
            ].map(([number, title, description]) => (
              <article key={number} className="rounded-3xl border border-[#e7eeeb] bg-[#fbfdfc] p-6">
                <span className="text-sm font-black text-[#087b67]">{number}</span>
                <h3 className="mt-5 text-lg font-extrabold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-[#718078]">{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <footer id="conductores" className="bg-[#102c27] px-5 py-10 text-white sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div><p className="text-lg font-black tracking-[0.16em]">CERCOYA</p><p className="mt-1 text-sm text-white/55">Movilidad conectada para toda España.</p></div>
          <p className="text-sm text-white/60">Taxi y VTC · Verificación de conductores</p>
          <p className="text-xs text-white/40">© {new Date().getFullYear()} CERCOYA</p>
        </div>
      </footer>
    </main>
  );
}
