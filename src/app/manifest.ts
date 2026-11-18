import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Dafter · the hanout notebook, made bankable",
    short_name: "Dafter",
    description: "Co-signed shop credit, QR and tap payments, offline acceptance and fraud protection for neighbourhood shops.",
    id: "/",
    start_url: "/login",
    scope: "/",
    lang: "ar",
    dir: "rtl",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0a0b11",
    theme_color: "#7a6aff",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
    shortcuts: [
      { name: "Shop app", url: "/m" },
      { name: "Customer app", url: "/c" },
    ],
  };
}
