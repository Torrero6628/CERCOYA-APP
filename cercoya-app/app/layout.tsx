import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import ServiceWorkerRegister from "./components/ServiceWorkerRegister";
import SessionRefresh from "./components/SessionRefresh";
import LegalFooter from "./components/LegalFooter";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  applicationName: "TAXIYA-APP",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "TAXIYA" },
  icons: {
    icon: [
      { url: "/taxiya-icon-192.svg", sizes: "192x192", type: "image/svg+xml" },
      { url: "/taxiya-icon-512.svg", sizes: "512x512", type: "image/svg+xml" },
    ],
  },
  title: "TAXIYA-APP | Taxi y VTC en España",
  description: "TAXIYA-APP: taxi y VTC en 16 provincias de Madrid, Cataluña, Comunidad Valenciana y Andalucía.",
};

export const viewport = {
  themeColor: "#AA151B",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <head>
        <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossOrigin="anonymous" />
      </head>
      <body className="min-h-full flex flex-col">
        <ServiceWorkerRegister />
        <SessionRefresh />
        {children}
        <LegalFooter />
      </body>
    </html>
  );
}
