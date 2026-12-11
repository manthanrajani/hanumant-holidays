import type { MetadataRoute } from "next";
import { getAllPackageSlugs, getDestinations } from "@/lib/api";
import { site } from "@/lib/site";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [slugs, destinations] = await Promise.all([getAllPackageSlugs(), getDestinations()]);
  const staticPages = ["", "/tours", "/destinations", "/group-tours", "/yatra", "/honeymoon", "/customised-tour", "/about", "/contact", "/privacy", "/terms", "/cancellation-policy"];
  return [
    ...staticPages.map((p) => ({ url: `${site.url}${p}`, changeFrequency: "weekly" as const, priority: p === "" ? 1 : 0.7 })),
    ...slugs.map((s) => ({ url: `${site.url}/tours/${s}`, changeFrequency: "weekly" as const, priority: 0.9 })),
    ...destinations.map((d) => ({ url: `${site.url}/destinations/${d.slug}`, changeFrequency: "monthly" as const, priority: 0.8 })),
  ];
}
