import type { MetadataRoute } from "next";

/** Lets phones add the site to the home screen with the siftə icon. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "siftə.az",
    short_name: "siftə",
    description: "Kənd təsərrüfatı elanları",
    lang: "az",
    start_url: "/kesf",
    display: "standalone",
    background_color: "#ffc52e",
    theme_color: "#0f4a35",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
