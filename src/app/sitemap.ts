import type { MetadataRoute } from "next";
import { site } from "@/config/site";

/** Static routes come from site.routes; append dynamic routes (blog posts, services…) here. */
export default function sitemap(): MetadataRoute.Sitemap {
  return site.routes.map((path) => ({
    url: `${site.url}${path === "/" ? "" : path}`,
    changeFrequency: "monthly",
    priority: path === "/" ? 1 : 0.7,
  }));
}
