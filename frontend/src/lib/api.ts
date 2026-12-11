"use cache";

/**
 * Data access layer.
 *
 * Every function here mirrors an endpoint of the FastAPI backend
 * (see BACKEND_PROMPT.md §6). Right now they read local mock data.
 * To go live, replace each body with a fetch to `${API_URL}/api/v1/...`
 * and keep `cacheTag()` so admin edits can revalidate pages on demand.
 */

import { cacheLife, cacheTag } from "next/cache";
import { destinations } from "./data/destinations";
import { packages } from "./data/packages";
import { homeFaqs, testimonials, themes } from "./data/content";
import type { Destination, Package, PackageCard, PackageFilters, Paginated } from "./types";

const PAGE_SIZE = 12;

function toCard(p: Package): PackageCard {
  const next = p.departures.find((d) => d.status !== "sold_out");
  return {
    slug: p.slug,
    title: p.title,
    region: p.region,
    tour_type: p.tour_type,
    themes: p.themes,
    duration_days: p.duration_days,
    duration_nights: p.duration_nights,
    route: p.route,
    includes: p.includes,
    base_price: p.base_price,
    original_price: p.original_price,
    price_unit: p.price_unit,
    rating: p.rating,
    rating_count: p.rating_count,
    is_bestseller: p.is_bestseller,
    meal_plan: p.meal_plan,
    image: p.images[0],
    next_departure: next?.start_date,
    seats_left: next?.seats_left,
  };
}

const popularity = (p: Package) => p.rating_count * p.rating + (p.is_bestseller ? 400 : 0);

/** GET /packages */
export async function getPackages(filters: PackageFilters = {}): Promise<Paginated<PackageCard>> {
  cacheTag("packages");
  cacheLife("hours");

  let list = packages.slice();
  const q = filters.q?.trim().toLowerCase();
  if (q) {
    list = list.filter((p) =>
      [p.title, p.summary, ...p.route, ...p.destinations].join(" ").toLowerCase().includes(q),
    );
  }
  if (filters.destination) list = list.filter((p) => p.destinations.includes(filters.destination!));
  if (filters.region) list = list.filter((p) => p.region === filters.region);
  if (filters.theme) list = list.filter((p) => p.themes.includes(filters.theme!));
  if (filters.tour_type) list = list.filter((p) => p.tour_type === filters.tour_type);
  if (filters.duration) {
    const [min, max] = filters.duration === "13+" ? [13, 99] : filters.duration.split("-").map(Number);
    list = list.filter((p) => p.duration_days >= min && p.duration_days <= max);
  }
  if (filters.min_price) list = list.filter((p) => p.base_price >= filters.min_price!);
  if (filters.max_price) list = list.filter((p) => p.base_price <= filters.max_price!);
  if (filters.month) {
    list = list.filter((p) =>
      p.departures.some((d) => d.start_date.startsWith(filters.month!) && d.status !== "sold_out"),
    );
  }

  switch (filters.sort) {
    case "price_asc":
      list.sort((a, b) => a.base_price - b.base_price);
      break;
    case "price_desc":
      list.sort((a, b) => b.base_price - a.base_price);
      break;
    case "duration":
      list.sort((a, b) => a.duration_days - b.duration_days);
      break;
    case "rating":
      list.sort((a, b) => b.rating - a.rating || b.rating_count - a.rating_count);
      break;
    default:
      list.sort((a, b) => popularity(b) - popularity(a));
  }

  const page = Math.max(1, filters.page ?? 1);
  const total = list.length;
  return {
    items: list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(toCard),
    total,
    page,
    page_size: PAGE_SIZE,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

/** GET /packages/featured */
export async function getFeaturedPackages() {
  cacheTag("packages");
  cacheLife("hours");
  const sorted = packages.slice().sort((a, b) => popularity(b) - popularity(a));
  return {
    trending: sorted.slice(0, 8).map(toCard),
    featured_of_month: toCard(packages.find((p) => p.is_featured_of_month) ?? sorted[0]),
    international: sorted.filter((p) => p.region === "international").slice(0, 6).map(toCard),
    yatra: sorted.filter((p) => p.themes.includes("pilgrimage")).slice(0, 3).map(toCard),
  };
}

/** GET /packages/{slug} */
export async function getPackage(slug: string): Promise<Package | null> {
  cacheTag("packages", `package:${slug}`);
  cacheLife("hours");
  return packages.find((p) => p.slug === slug) ?? null;
}

/** GET /packages/{slug}/similar */
export async function getSimilarPackages(slug: string): Promise<PackageCard[]> {
  cacheTag("packages");
  cacheLife("hours");
  const p = packages.find((x) => x.slug === slug);
  if (!p) return [];
  return packages
    .filter((x) => x.slug !== slug)
    .map((x) => ({
      x,
      score:
        x.destinations.filter((d) => p.destinations.includes(d)).length * 5 +
        x.themes.filter((t) => p.themes.includes(t)).length * 2 +
        (x.region === p.region ? 2 : 0) -
        Math.abs(x.base_price - p.base_price) / 20000,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map(({ x }) => toCard(x));
}

export async function getAllPackageSlugs() {
  cacheTag("packages");
  return packages.map((p) => p.slug);
}

/** GET /destinations */
export async function getDestinations(region?: Destination["region"]) {
  cacheTag("destinations");
  cacheLife("days");
  const list = region ? destinations.filter((d) => d.region === region) : destinations;
  return list.map((d) => {
    const pk = packages.filter((p) => p.destinations.includes(d.slug));
    return {
      ...d,
      package_count: pk.length,
      from_price: pk.length ? Math.min(...pk.map((p) => p.base_price)) : undefined,
    };
  });
}

/** GET /destinations/{slug} */
export async function getDestination(slug: string) {
  cacheTag("destinations", `destination:${slug}`);
  cacheLife("days");
  const d = destinations.find((x) => x.slug === slug);
  if (!d) return null;
  const pk = packages.filter((p) => p.destinations.includes(slug)).map(toCard);
  return { ...d, packages: pk };
}

/** GET /group-departures */
export async function getGroupDepartures() {
  cacheTag("packages");
  cacheLife("hours");
  return packages
    .filter((p) => p.tour_type === "group")
    .flatMap((p) =>
      p.departures.map((d) => ({
        ...d,
        package_slug: p.slug,
        package_title: p.title,
        image: p.images[0],
        region: p.region,
        duration_days: p.duration_days,
        duration_nights: p.duration_nights,
        themes: p.themes,
      })),
    )
    .sort((a, b) => a.start_date.localeCompare(b.start_date));
}

/** GET /search/suggest — used client-side through a route handler */
export async function getSearchIndex() {
  cacheTag("packages", "destinations");
  cacheLife("days");
  return [
    ...destinations.map((d) => ({
      type: "destination" as const,
      title: d.name,
      subtitle: d.area,
      slug: d.slug,
      image: d.image,
    })),
    ...packages.map((p) => ({
      type: "package" as const,
      title: p.title,
      subtitle: `${p.duration_days}D / ${p.duration_nights}N · ${p.route.slice(0, 3).join(", ")}`,
      slug: p.slug,
      image: p.images[0],
    })),
  ];
}

export async function getThemes() {
  cacheLife("days");
  return themes;
}

export async function getTestimonials() {
  cacheTag("testimonials");
  cacheLife("days");
  return testimonials;
}

export async function getHomeFaqs() {
  cacheTag("faqs");
  cacheLife("days");
  return homeFaqs;
}
