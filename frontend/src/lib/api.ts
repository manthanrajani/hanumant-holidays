"use cache";

/**
 * Data access layer for the public site.
 *
 * Reads the FastAPI backend (`API_URL`, e.g. http://localhost:8000). Without it, falls back to the
 * bundled sample data in `sample-api.ts`, so the site still builds and runs with no backend.
 *
 * Every function is cached and tagged. After an admin edit the backend POSTs the matching tags to
 * /api/revalidate (needs REVALIDATE_SECRET here = NEXT_REVALIDATE_SECRET in the backend), so pages
 * update within seconds; otherwise they refresh when their cache life runs out.
 */

import { cacheLife, cacheTag } from "next/cache";
import * as sample from "./sample-api";
import { defaultSite, type SiteSettings } from "./site";
import type { Destination, Package, PackageCard, PackageFilters, Paginated, Testimonial, Theme } from "./types";

const PAGE_SIZE = 12;

const API = (process.env.API_URL || process.env.NEXT_PUBLIC_API_URL?.replace(/\/api\/v1\/?$/, "") || "").replace(/\/$/, "");

type Params = Record<string, string | number | boolean | null | undefined>;

/** GET /api/v1/<path>. Returns null on 404; throws on anything else so a failed refresh keeps the last good page. */
async function get<T>(path: string, params: Params = {}): Promise<T | null> {
  const url = new URL(`${API}/api/v1/${path}`);
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  const res = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(10_000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`API ${res.status} for ${url.pathname}${url.search}`);
  return (await res.json()) as T;
}

async function getList<T>(path: string, params: Params = {}): Promise<T> {
  const data = await get<T>(path, params);
  if (data === null) throw new Error(`API 404 for ${path}`);
  return data;
}

type GroupDeparture = Awaited<ReturnType<typeof sample.getGroupDepartures>>[number];
type DestinationWithStats = Destination & { package_count: number; from_price?: number | null };
type SearchItem = { type: "destination" | "package"; title: string; subtitle: string; slug: string; image: string };

/** GET /packages */
export async function getPackages(filters: PackageFilters = {}): Promise<Paginated<PackageCard>> {
  cacheTag("packages");
  cacheLife("hours");
  if (!API) return sample.getPackages(filters);
  return getList<Paginated<PackageCard>>("packages", { ...filters, page_size: PAGE_SIZE });
}

/** GET /packages/featured */
export async function getFeaturedPackages(): Promise<{
  trending: PackageCard[];
  featured_of_month: PackageCard | null;
  international: PackageCard[];
  yatra: PackageCard[];
}> {
  cacheTag("packages");
  cacheLife("hours");
  if (!API) return sample.getFeaturedPackages();
  const f = await getList<{ trending: PackageCard[]; featured_of_month: PackageCard | null; international: PackageCard[]; yatra: PackageCard[] }>(
    "packages/featured",
  );
  // If no package is marked "tour of the month", feature the most popular one.
  return { ...f, featured_of_month: f.featured_of_month ?? f.trending[0] ?? null };
}

/** GET /packages/{slug} */
export async function getPackage(slug: string): Promise<Package | null> {
  cacheTag("packages", `package:${slug}`);
  cacheLife("hours");
  if (!API) return sample.getPackage(slug);
  return get<Package>(`packages/${encodeURIComponent(slug)}`);
}

/** GET /packages/{slug}/similar */
export async function getSimilarPackages(slug: string): Promise<PackageCard[]> {
  cacheTag("packages");
  cacheLife("hours");
  if (!API) return sample.getSimilarPackages(slug);
  return (await get<PackageCard[]>(`packages/${encodeURIComponent(slug)}/similar`)) ?? [];
}

/** Slugs of every published package (static params, sitemap). */
export async function getAllPackageSlugs(): Promise<string[]> {
  cacheTag("packages");
  cacheLife("hours");
  if (!API) return sample.getAllPackageSlugs();
  const data = await getList<{ packages: { slug: string }[] }>("sitemap-data");
  return data.packages.map((p) => p.slug);
}

/** GET /destinations */
export async function getDestinations(region?: Destination["region"]): Promise<DestinationWithStats[]> {
  cacheTag("destinations", "packages");
  cacheLife("days");
  if (!API) return sample.getDestinations(region);
  return getList<DestinationWithStats[]>("destinations", { region });
}

/** GET /destinations/{slug} */
export async function getDestination(slug: string): Promise<(Destination & { packages: PackageCard[] }) | null> {
  cacheTag("destinations", `destination:${slug}`, "packages");
  cacheLife("days");
  if (!API) return sample.getDestination(slug);
  return get<Destination & { packages: PackageCard[] }>(`destinations/${encodeURIComponent(slug)}`);
}

/** GET /group-departures */
export async function getGroupDepartures(): Promise<GroupDeparture[]> {
  cacheTag("packages", "group-departures");
  cacheLife("hours");
  if (!API) return sample.getGroupDepartures();
  return getList<GroupDeparture[]>("group-departures");
}

/** Everything the home search box can suggest, filtered instantly in the browser. */
/** Every published tour, in the site's recommended order: the Customized Tour form lists them. */
export async function getTourOptions(): Promise<{ slug: string; title: string; region: PackageCard["region"]; days: number }[]> {
  cacheTag("packages");
  cacheLife("hours");
  const pages: Paginated<PackageCard>[] = [];
  if (!API) {
    for (let page = 1; page <= 20; page++) {
      const res = await sample.getPackages({ page });
      pages.push(res);
      if (page >= res.pages) break;
    }
  } else {
    const first = await getList<Paginated<PackageCard>>("packages", { page_size: 50 });
    const rest = await Promise.all(
      Array.from({ length: Math.min(first.pages, 10) - 1 }, (_, i) => getList<Paginated<PackageCard>>("packages", { page_size: 50, page: i + 2 })),
    );
    pages.push(first, ...rest);
  }
  return pages.flatMap((p) => p.items).map((p) => ({ slug: p.slug, title: p.title, region: p.region, days: p.duration_days }));
}

export async function getSearchIndex(): Promise<SearchItem[]> {
  cacheTag("packages", "destinations");
  cacheLife("hours");
  if (!API) return sample.getSearchIndex();
  const [destinations, first] = await Promise.all([
    getList<DestinationWithStats[]>("destinations"),
    getList<Paginated<PackageCard>>("packages", { page_size: 50 }),
  ]);
  const rest = await Promise.all(
    Array.from({ length: Math.min(first.pages, 10) - 1 }, (_, i) => getList<Paginated<PackageCard>>("packages", { page_size: 50, page: i + 2 })),
  );
  const packages = [first, ...rest].flatMap((p) => p.items);
  return [
    ...destinations.map((d) => ({ type: "destination" as const, title: d.name, subtitle: d.area, slug: d.slug, image: d.image })),
    ...packages.map((p) => ({
      type: "package" as const,
      title: p.title,
      subtitle: `${p.duration_days}D / ${p.duration_nights}N · ${p.route.slice(0, 3).join(", ")}`,
      slug: p.slug,
      image: p.image,
    })),
  ];
}

/** GET /themes */
export async function getThemes(): Promise<Theme[]> {
  cacheTag("themes");
  cacheLife("days");
  if (!API) return sample.getThemes();
  return getList<Theme[]>("themes");
}

/** GET /testimonials */
export async function getTestimonials(): Promise<Testimonial[]> {
  cacheTag("testimonials");
  cacheLife("days");
  if (!API) return sample.getTestimonials();
  return (await getList<Paginated<Testimonial>>("testimonials", { page_size: 20 })).items;
}

/** GET /faqs?scope=home */
export async function getHomeFaqs(): Promise<{ question: string; answer: string }[]> {
  cacheTag("faqs");
  cacheLife("days");
  if (!API) return sample.getHomeFaqs();
  return getList<{ question: string; answer: string }[]>("faqs", { scope: "home" });
}

type ApiSettings = {
  name: string;
  tagline: string;
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  hours: string;
  socials: Record<string, string>;
  stats: { value: number; suffix: string; label: string }[];
  google_rating: number;
  google_reviews: number;
  branches: { city: string; address: string; phone: string }[];
  accreditations: string[];
};

/** GET /settings/public: contact details, socials and trust numbers edited under Admin → Site settings. */
export async function getSiteSettings(): Promise<SiteSettings> {
  cacheTag("settings");
  cacheLife("days");
  if (!API) return defaultSite;
  const s = await get<ApiSettings>("settings/public");
  if (!s) return defaultSite;
  // Anything left blank in the admin keeps the built-in default.
  const pick = <T,>(value: T | null | undefined, fallback: T): T =>
    value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0) || (typeof value === "number" && value <= 0)
      ? fallback
      : value;
  const phone = pick(s.phone, defaultSite.phone);
  return {
    ...defaultSite,
    name: pick(s.name, defaultSite.name),
    tagline: pick(s.tagline, defaultSite.tagline),
    phone,
    phoneHref: `tel:${phone.replace(/[^\d+]/g, "")}`,
    whatsapp: pick(s.whatsapp?.replace(/\D/g, ""), defaultSite.whatsapp),
    email: pick(s.email, defaultSite.email),
    address: pick(s.address, defaultSite.address),
    hours: pick(s.hours, defaultSite.hours),
    socials: Object.keys(s.socials ?? {}).length ? s.socials : defaultSite.socials,
    stats: pick(s.stats, defaultSite.stats),
    googleRating: pick(s.google_rating, defaultSite.googleRating),
    googleReviews: pick(s.google_reviews, defaultSite.googleReviews),
    branches: pick(s.branches, defaultSite.branches),
    accreditations: pick(s.accreditations, defaultSite.accreditations),
  };
}
