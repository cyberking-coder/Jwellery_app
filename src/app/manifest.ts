import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Chandni Jewellers", short_name: "Chandni", start_url: "/", display: "standalone", background_color: "#F8F7F3", theme_color: "#F8F7F3",
    icons: [{ src: "/app-icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/app-icon-512.png", sizes: "512x512", type: "image/png" }],
  };
}
