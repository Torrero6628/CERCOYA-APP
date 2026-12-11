"use client";

import { useEffect, useRef, useState } from "react";

type LeafletMap = {
  setView(center: [number, number], zoom: number): LeafletMap;
  remove(): void;
};
type LeafletMarker = { addTo(map: LeafletMap): LeafletMarker; bindPopup(text: string): LeafletMarker; openPopup(): void };
type LeafletLayer = { addTo(map: LeafletMap): LeafletLayer };
type LeafletNamespace = {
  map(element: HTMLElement, options: { scrollWheelZoom: boolean }): LeafletMap;
  tileLayer(url: string, options: { attribution: string; maxZoom: number }): LeafletLayer;
  circleMarker(point: [number, number], options: { radius: number; color: string; fillColor: string; fillOpacity: number }): LeafletMarker;
};

declare global {
  interface Window { L?: LeafletNamespace; }
}

const cities: Array<{ name: string; point: [number, number] }> = [
  { name: "Madrid", point: [40.4168, -3.7038] },
  { name: "Valencia", point: [39.4699, -0.3763] },
  { name: "Alicante", point: [38.3452, -0.481] },
  { name: "Barcelona", point: [41.3874, 2.1686] },
  { name: "Málaga", point: [36.7213, -4.4214] },
  { name: "Sevilla", point: [37.3891, -5.9845] },
];

export default function SpainMap() {
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const [status, setStatus] = useState("Mapa de España · Taxi y VTC");
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const start = () => {
      if (cancelled || !element.current || !window.L || map.current) return;
      const leaflet = window.L;
      const instance = leaflet.map(element.current, { scrollWheelZoom: false }).setView([40.1, -3.7], 5.7);
      leaflet.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(instance);
      cities.forEach((city) => {
        leaflet.circleMarker(city.point, {
          radius: 7, color: "#ffffff", fillColor: "#087b67", fillOpacity: 1,
        }).addTo(instance).bindPopup(city.name + " · TAXIYA");
      });
      map.current = instance;
    };

    if (window.L) start();
    else {
      const existing = document.querySelector<HTMLScriptElement>('script[data-taxiya-leaflet="true"]');
      const script = existing || document.createElement("script");
      if (!existing) {
        script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
        script.async = true;
        script.dataset.taxiyaLeaflet = "true";
        document.head.appendChild(script);
      }
      script.addEventListener("load", start);
    }
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
  }, []);

  function locate() {
    if (!navigator.geolocation || !map.current || !window.L) {
      setStatus("Activa la ubicación del teléfono para centrar el mapa.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const point: [number, number] = [position.coords.latitude, position.coords.longitude];
        map.current?.setView(point, 14);
        window.L?.circleMarker(point, {
          radius: 10, color: "#ffffff", fillColor: "#e06b35", fillOpacity: 1,
        }).addTo(map.current as LeafletMap).bindPopup("Tu ubicación").openPopup();
        setStatus("Tu ubicación está marcada en el mapa.");
        setLocating(false);
      },
      () => {
        setStatus("No se pudo obtener la ubicación. Comprueba los permisos del navegador.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 10000 },
    );
  }

  return (
    <section className="relative overflow-hidden rounded-[2rem] border border-[#dce9e2] bg-white p-3 shadow-[0_25px_70px_-35px_rgba(13,54,46,0.35)]">
      <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2">
        <div>
          <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-[#087b67]">TAXIYA · ESPAÑA</p>
          <p className="text-sm font-extrabold text-[#172a25]">Mapa interactivo</p>
        </div>
        <button type="button" onClick={locate} disabled={locating} className="rounded-xl bg-[#087b67] px-3 py-2 text-xs font-bold text-white disabled:opacity-60">
          {locating ? "Localizando…" : "◎ Mi ubicación"}
        </button>
      </div>
      <div ref={element} className="h-[420px] w-full rounded-2xl bg-[#e6efe9] sm:h-[520px]" aria-label="Mapa interactivo de España" />
      <p className="px-3 py-3 text-xs text-[#64766f]" role="status">{status}</p>
    </section>
  );
}
