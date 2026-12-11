import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "TAXIYA-APP · Taxi y VTC en España",
    short_name: "TAXIYA",
    description: "Solicita taxi o VTC en España con TAXIYA.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f5f8f6",
    theme_color: "#087b67",
    lang: "es",
    icons: [
      {
        src: "/taxiya-icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
