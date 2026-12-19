import type { Metadata, Viewport } from "next";
// Fonts are bundled with the app (no call to Google at build time or in the browser).
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";

export const metadata: Metadata = {
  title: "Monday Joy",
  description: "Monday Joy : un seul outil pour les clients, les techniciens et le back-office de Brévane Froid & Cuisine.",
  icons: { icon: "/logo.png", apple: "/logo.png" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0f1b2d" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
