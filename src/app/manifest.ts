import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Dafter · the hanout notebook, made bankable",
    short_name: "Dafter",
    description: "Co-signed shop credit, QR and tap payments, offline acceptance and fraud protection for neighbourhood shops.",
    start_url: "/live",
    display: "standalone",
    orientation: "any",
    background_color: "#f6f1e6",
    theme_color: "#4b3fd8",
    icons: [
      { src: "/icon", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
    shortcuts: [
      { name: "Shop app", url: "/m" },
      { name: "Customer app", url: "/c" },
      { name: "Network console", url: "/ops" },
    ],
  };
}
