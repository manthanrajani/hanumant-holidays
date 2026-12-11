import type { PackageFilters } from "./types";

type SP = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
const num = (v: string | string[] | undefined) => {
  const n = Number(one(v));
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

export function parseFilters(sp: SP): PackageFilters {
  const region = one(sp.region);
  const duration = one(sp.duration);
  const sort = one(sp.sort);
  return {
    q: one(sp.q),
    destination: one(sp.destination),
    region: region === "india" || region === "international" ? region : undefined,
    theme: one(sp.theme) as PackageFilters["theme"],
    tour_type: one(sp.tour_type) as PackageFilters["tour_type"],
    duration: ["1-5", "6-8", "9-12", "13+"].includes(duration ?? "") ? (duration as PackageFilters["duration"]) : undefined,
    min_price: num(sp.min_price),
    max_price: num(sp.max_price),
    month: /^\d{4}-\d{2}$/.test(one(sp.month) ?? "") ? one(sp.month) : undefined,
    sort: ["recommended", "popular", "price_asc", "price_desc", "duration", "rating"].includes(sort ?? "") ? (sort as PackageFilters["sort"]) : undefined,
    page: num(sp.page),
  };
}

export function filtersToQuery(f: PackageFilters) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) {
    if (v !== undefined && v !== "" && v !== null) p.set(k, String(v));
  }
  return p.toString();
}
