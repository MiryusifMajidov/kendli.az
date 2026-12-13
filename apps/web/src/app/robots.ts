import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/components/marketing/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/kabinet", "/gelenler", "/elan-yerlesdir", "/session"],
    },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
