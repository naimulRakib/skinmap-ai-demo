import type { MetadataRoute } from "next";

/** Lets people add the app to the home screen. On iPhone, notifications only work from there. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "স্কিনম্যাপ এআই", short_name: "স্কিনম্যাপ", lang: "bn", start_url: "/bn/home", scope: "/", display: "standalone",
    background_color: "#F8FAFC", theme_color: "#101828",
    icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png" }],
  };
}
