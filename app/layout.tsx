import type { Metadata, Viewport } from "next";
// Fonts are bundled with the app (no call to Google at build time or in the browser).
// Atkinson Hyperlegible was drawn for low-vision readers: it stays readable on a phone in a van.
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import "@fontsource-variable/bricolage-grotesque";
import "./globals.css";

export const metadata: Metadata = {
  title: "Brévane 2.0",
  description: "Un seul outil pour les techniciens, le bureau et le planning de Brévane Froid & Cuisine.",
  icons: { icon: "/icons/192", apple: "/icons/180" },
  appleWebApp: { capable: true, title: "Brévane", statusBarStyle: "default" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0b2239" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
