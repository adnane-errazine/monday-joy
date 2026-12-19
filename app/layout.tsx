import type { Metadata, Viewport } from "next";
// Fonts are bundled with the app (no call to Google at build time or in the browser).
import "@fontsource-variable/manrope";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";

export const metadata: Metadata = {
  title: "Brévane 2.0",
  description: "Un seul outil pour les techniciens, le planning, le bureau et les clients de Brévane Froid & Cuisine.",
  icons: { icon: "/icons/192", apple: "/icons/180" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0f1b2d" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
