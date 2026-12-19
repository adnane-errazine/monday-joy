import type { MetadataRoute } from "next";

// Lets a technician add the app to the phone's home screen: it then opens full screen,
// straight on the round, like an installed app. No app store, no licence per phone.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Brévane 2.0, technicien",
    short_name: "Brévane",
    description: "Ma tournée du jour et le compte rendu dicté à la fin de chaque intervention.",
    lang: "fr",
    start_url: "/technicien",
    display: "standalone",
    background_color: "#edf2f5",
    theme_color: "#0b2239",
    icons: [
      { src: "/icons/192", sizes: "192x192", type: "image/png" },
      { src: "/icons/512", sizes: "512x512", type: "image/png" },
      { src: "/icons/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
