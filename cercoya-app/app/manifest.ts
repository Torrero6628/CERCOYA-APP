import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "TAXIYA — Taxi y VTC en España",
    short_name: "TAXIYA",
    description: "Solicita taxi o VTC y conecta con conductores en toda España.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#FFFBF2",
    theme_color: "#AA151B",
    lang: "es",
    icons: [
      {
        src: "/taxiya-icon-192.svg",
        sizes: "192x192",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/taxiya-icon-512.svg",
        sizes: "512x512",
        type: "image/svg+xml",
        purpose: "any maskable",
      },
    ],
  };
}
