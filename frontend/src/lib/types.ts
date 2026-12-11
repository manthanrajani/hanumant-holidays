/**
 * Types mirror the FastAPI public API's response schemas (snake_case), so the
 * live API (src/lib/api.ts) and the sample data (src/lib/sample-api.ts) are interchangeable.
 */

export type Region = "india" | "international";
export type TourType = "group" | "private" | "customisable";
export type MealPlan = "veg" | "jain" | "veg_jain" | "mixed";
export type PriceUnit = "per_person_twin" | "per_couple";

export type ThemeSlug =
  | "honeymoon"
  | "family"
  | "pilgrimage"
  | "adventure"
  | "beach"
  | "hill-station"
  | "wildlife"
  | "senior-citizen"
  | "heritage"
  | "group-tour";

export interface Theme {
  slug: ThemeSlug;
  name: string;
  icon: string; // lucide icon name, resolved in UI
}

export interface Destination {
  slug: string;
  name: string;
  region: Region;
  area: string; // state or country
  /** Defaults to India for domestic and to `area` for international destinations. */
  country?: string;
  tagline: string;
  description: string;
  image: string;
  best_time: string;
  ideal_duration: string;
  nearest_airport: string;
  highlights: string[];
  is_featured?: boolean;
}

export interface ItineraryDay {
  day: number;
  title: string;
  description: string;
  meals: ("B" | "L" | "D")[];
  overnight?: string | null;
}

export interface Departure {
  id: string;
  start_date: string; // YYYY-MM-DD
  end_date: string;
  price_twin: number;
  price_triple: number;
  price_single: number;
  price_child: number;
  total_seats: number;
  seats_left: number;
  status: "open" | "filling_fast" | "sold_out";
}

export interface Hotel {
  city: string;
  name: string;
  stars: 3 | 4 | 5;
  nights: number;
}

export interface Faq {
  question: string;
  answer: string;
}

export interface Package {
  slug: string;
  code: string;
  title: string;
  summary: string;
  region: Region;
  tour_type: TourType;
  themes: ThemeSlug[];
  destinations: string[]; // destination slugs
  duration_days: number;
  duration_nights: number;
  route: string[];
  start_city: string;
  highlights: string[];
  includes: { flights: boolean; hotel: boolean; meals: boolean; transfers: boolean; sightseeing: boolean };
  meal_plan: MealPlan;
  base_price: number;
  original_price?: number | null;
  price_unit: PriceUnit;
  rating: number;
  rating_count: number;
  is_bestseller?: boolean;
  is_featured_of_month?: boolean;
  images: string[];
  itinerary: ItineraryDay[];
  inclusions: string[];
  exclusions: string[];
  hotels: Hotel[];
  departures: Departure[];
  faqs: Faq[];
}

export type PackageCard = Pick<
  Package,
  | "slug"
  | "title"
  | "region"
  | "tour_type"
  | "themes"
  | "duration_days"
  | "duration_nights"
  | "route"
  | "includes"
  | "base_price"
  | "original_price"
  | "price_unit"
  | "rating"
  | "rating_count"
  | "is_bestseller"
  | "meal_plan"
> & { image: string; next_departure?: string | null; seats_left?: number | null };

export interface Testimonial {
  name: string;
  city: string;
  tour: string;
  rating: number;
  quote: string;
  photo: string;
  month: string;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  pages: number;
}

export interface PackageFilters {
  q?: string;
  destination?: string;
  region?: Region;
  theme?: ThemeSlug;
  tour_type?: TourType;
  duration?: "1-5" | "6-8" | "9-12" | "13+";
  min_price?: number;
  max_price?: number;
  month?: string; // YYYY-MM
  sort?: "recommended" | "popular" | "price_asc" | "price_desc" | "duration" | "rating";
  page?: number;
}
