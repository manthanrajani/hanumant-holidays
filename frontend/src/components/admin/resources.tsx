/* eslint-disable @next/next/no-img-element -- small admin thumbnails */

import { Star } from "lucide-react";
import type { ReactNode } from "react";
import { fmtDate, fmtStamp, label, rupees } from "@/lib/admin/format";
import type { FieldGroup } from "./fields";
import { Badge } from "./ui";

type Row = Record<string, unknown> & { id: string };

export type Column = { header: string; render: (r: Row) => ReactNode; className?: string };

export type ResourceDef = {
  key: string;
  title: string;
  singular: string;
  description: string;
  searchPlaceholder: string;
  columns: Column[];
  groups: FieldGroup[];
  defaults: Record<string, unknown>;
  /** Fields edited as `datetime-local` (converted to/from ISO in IST). */
  datetimes?: string[];
  rowTitle: (r: Row) => string;
  publicPath?: (r: Row) => string | null;
  wide?: boolean;
};

const s = (v: unknown) => (typeof v === "string" ? v : "");

const thumb = (src: unknown, round = false) =>
  src ? <img src={String(src)} alt="" className={`size-10 shrink-0 object-cover ${round ? "rounded-full" : "rounded-lg"}`} loading="lazy" /> : <span className={`size-10 shrink-0 bg-sand-100 ${round ? "rounded-full" : "rounded-lg"}`} />;

const published = (r: Row, key = "is_published") => (r[key] ? <Badge tone="green">● Live</Badge> : <Badge>Hidden</Badge>);

const SEO: FieldGroup = {
  title: "SEO (optional)",
  fields: [
    { name: "seo_title", label: "Page title", type: "text", maxLength: 160, nullable: true, wide: true },
    { name: "seo_description", label: "Meta description", type: "textarea", rows: 2, maxLength: 320, nullable: true, wide: true },
    { name: "og_image_url", label: "Social share image URL", type: "text", nullable: true, wide: true },
  ],
};

export const resources: Record<string, ResourceDef> = {
  destinations: {
    key: "destinations",
    title: "Destinations",
    singular: "destination",
    description: "Places with their own page, used to group packages.",
    searchPlaceholder: "Search name or area",
    rowTitle: (r) => s(r.name),
    publicPath: (r) => (r.is_published ? `/destinations/${s(r.slug)}` : null),
    wide: true,
    columns: [
      {
        header: "Destination",
        render: (r) => (
          <div className="flex items-center gap-3">
            {thumb(r.image)}
            <div>
              <p className="font-semibold text-ink-900">{s(r.name)}</p>
              <p className="text-xs text-ink-500">{[s(r.area), s(r.country)].filter(Boolean).join(", ")}</p>
            </div>
          </div>
        ),
      },
      { header: "Region", render: (r) => label(s(r.region)) },
      { header: "Featured", render: (r) => (r.is_featured ? <Badge tone="amber">Featured</Badge> : "–") },
      { header: "Status", render: (r) => published(r) },
      { header: "Order", render: (r) => String(r.sort_order ?? 0), className: "tabular-nums" },
    ],
    defaults: {
      name: "", slug: "", region: "india", area: "", country: "India", tagline: "", description: "", image: "", gallery: [],
      best_time: "", ideal_duration: "", nearest_airport: "", lat: null, lng: null, highlights: [],
      is_featured: false, is_published: true, sort_order: 0, seo_title: "", seo_description: "", og_image_url: "",
    },
    groups: [
      {
        fields: [
          { name: "name", label: "Name", type: "text", required: true, placeholder: "Kashmir" },
          { name: "slug", label: "URL slug", type: "slug", hint: "Leave empty to create it from the name." },
          { name: "region", label: "Region", type: "select", options: ["india", "international"] },
          { name: "area", label: "Area / state", type: "text", placeholder: "Jammu & Kashmir" },
          { name: "country", label: "Country", type: "text" },
          { name: "tagline", label: "Tagline", type: "text", placeholder: "Paradise on Earth", maxLength: 200 },
          { name: "description", label: "Description", type: "textarea", rows: 5, wide: true },
          { name: "image", label: "Main image", type: "image", wide: true },
          { name: "gallery", label: "Gallery", type: "gallery", wide: true },
        ],
      },
      {
        title: "Travel tips",
        fields: [
          { name: "best_time", label: "Best time to visit", type: "text", placeholder: "March to October" },
          { name: "ideal_duration", label: "Ideal duration", type: "text", placeholder: "5–7 days" },
          { name: "nearest_airport", label: "Nearest airport", type: "text" },
          { name: "highlights", label: "Highlights", type: "lines", rows: 4, hint: "One per line.", wide: true },
          { name: "lat", label: "Latitude", type: "number", nullable: true, min: -90, max: 90 },
          { name: "lng", label: "Longitude", type: "number", nullable: true, min: -180, max: 180 },
        ],
      },
      {
        title: "Visibility",
        fields: [
          { name: "is_published", label: "Published", type: "toggle" },
          { name: "is_featured", label: "Featured on the home page", type: "toggle" },
          { name: "sort_order", label: "Sort order", type: "number", hint: "Lower numbers show first." },
        ],
      },
      SEO,
    ],
  },

  themes: {
    key: "themes",
    title: "Themes",
    singular: "theme",
    description: "Trip styles like Honeymoon, Family or Pilgrimage, used as filters.",
    searchPlaceholder: "Search themes",
    rowTitle: (r) => s(r.name),
    columns: [
      { header: "Theme", render: (r) => <span className="font-semibold text-ink-900">{s(r.name)}</span> },
      { header: "Slug", render: (r) => <span className="font-mono text-xs">{s(r.slug)}</span> },
      { header: "Icon", render: (r) => s(r.icon) },
      { header: "Status", render: (r) => published(r) },
      { header: "Order", render: (r) => String(r.sort_order ?? 0) },
    ],
    defaults: { name: "", slug: "", icon: "Sparkles", description: "", sort_order: 0, is_published: true },
    groups: [
      {
        fields: [
          { name: "name", label: "Name", type: "text", required: true },
          { name: "slug", label: "URL slug", type: "slug", hint: "Leave empty to create it from the name." },
          { name: "icon", label: "Icon", type: "text", hint: <>A Lucide icon name, e.g. Heart, Users, Mountain (see lucide.dev/icons).</> },
          { name: "sort_order", label: "Sort order", type: "number" },
          { name: "description", label: "Description", type: "textarea", wide: true },
          { name: "is_published", label: "Published", type: "toggle" },
        ],
      },
    ],
  },

  "cancellation-policies": {
    key: "cancellation-policies",
    title: "Cancellation policies",
    singular: "policy",
    description: "Refund rules by days before departure. Attach one to each package.",
    searchPlaceholder: "Search policies",
    rowTitle: (r) => s(r.name),
    columns: [
      { header: "Policy", render: (r) => <span className="font-semibold text-ink-900">{s(r.name)}</span> },
      {
        header: "Refunds",
        render: (r) => (
          <span className="text-xs text-ink-700">
            {((r.slabs as { days_before: number; refund_percent: number }[]) ?? []).map((sl) => `${sl.days_before}+ d: ${sl.refund_percent}%`).join(" · ") || "–"}
          </span>
        ),
      },
      { header: "Updated", render: (r) => fmtDate(s(r.updated_at)) },
    ],
    defaults: { name: "", slabs: [{ days_before: 30, refund_percent: 75 }, { days_before: 15, refund_percent: 50 }, { days_before: 0, refund_percent: 0 }], terms: "" },
    groups: [
      {
        fields: [
          { name: "name", label: "Name", type: "text", required: true, wide: true, placeholder: "Standard domestic" },
          { name: "slabs", label: "Refund slabs", type: "slabs", wide: true, hint: "Refund the customer gets if they cancel at least this many days before departure." },
          { name: "terms", label: "Terms shown to customers", type: "textarea", rows: 6, wide: true },
        ],
      },
    ],
  },

  testimonials: {
    key: "testimonials",
    title: "Testimonials",
    singular: "testimonial",
    description: "Customer reviews shown on the home page and tour pages.",
    searchPlaceholder: "Search name, city or tour",
    rowTitle: (r) => s(r.customer_name),
    columns: [
      {
        header: "Customer",
        render: (r) => (
          <div className="flex items-center gap-3">
            {thumb(r.photo_url, true)}
            <div>
              <p className="font-semibold text-ink-900">{s(r.customer_name)}</p>
              <p className="text-xs text-ink-500">{s(r.city)}</p>
            </div>
          </div>
        ),
      },
      {
        header: "Review",
        render: (r) => (
          <div className="max-w-md">
            <p className="flex items-center gap-0.5 text-amber-500">
              {Array.from({ length: Number(r.rating) || 0 }, (_, i) => (
                <Star key={i} className="size-3.5 fill-current" />
              ))}
            </p>
            <p className="line-clamp-2 text-xs text-ink-700">{s(r.body)}</p>
          </div>
        ),
      },
      { header: "Tour", render: (r) => <span className="text-xs">{s(r.tour_name) || "–"}</span> },
      { header: "Status", render: (r) => <span className="flex gap-1">{published(r)}{r.is_featured ? <Badge tone="amber">Featured</Badge> : null}</span> },
    ],
    defaults: {
      customer_name: "", city: "", package_id: null, tour_name: "", rating: 5, title: "", body: "", photo_url: "", travel_month: "",
      is_featured: false, is_published: true, source: "site", sort_order: 0,
    },
    groups: [
      {
        fields: [
          { name: "customer_name", label: "Customer name", type: "text", required: true },
          { name: "city", label: "City", type: "text" },
          { name: "rating", label: "Rating (1–5)", type: "rating", required: true },
          { name: "travel_month", label: "Travelled in", type: "text", placeholder: "Oct 2026" },
          { name: "package_id", label: "Package", type: "package", nullable: true, hint: "Shows the review on that tour's page." },
          { name: "tour_name", label: "Tour name (as shown)", type: "text" },
          { name: "title", label: "Headline", type: "text", wide: true },
          { name: "body", label: "Review", type: "textarea", rows: 5, required: true, wide: true, maxLength: 3000 },
          { name: "photo_url", label: "Photo", type: "image", wide: true },
          { name: "source", label: "Source", type: "select", options: [{ value: "site", label: "Our website" }, { value: "google", label: "Google review" }] },
          { name: "sort_order", label: "Sort order", type: "number" },
          { name: "is_published", label: "Published", type: "toggle" },
          { name: "is_featured", label: "Featured on the home page", type: "toggle" },
        ],
      },
    ],
  },

  faqs: {
    key: "faqs",
    title: "FAQs",
    singular: "FAQ",
    description: "General questions. Package-specific FAQs live in each package.",
    searchPlaceholder: "Search questions",
    rowTitle: (r) => s(r.question),
    columns: [
      { header: "Question", render: (r) => <p className="max-w-xl font-medium text-ink-900">{s(r.question)}</p> },
      { header: "Shown on", render: (r) => <Badge tone="blue">{label(s(r.scope))}</Badge> },
      { header: "Status", render: (r) => published(r) },
      { header: "Order", render: (r) => String(r.sort_order ?? 0) },
    ],
    defaults: { scope: "home", question: "", answer: "", sort_order: 0, is_published: true },
    groups: [
      {
        fields: [
          { name: "question", label: "Question", type: "text", required: true, wide: true },
          { name: "answer", label: "Answer", type: "textarea", rows: 5, required: true, wide: true },
          {
            name: "scope",
            label: "Shown on",
            type: "select",
            options: [
              { value: "home", label: "Home page" },
              { value: "general", label: "General" },
              { value: "booking", label: "Booking & payments" },
              { value: "group-tours", label: "Group tours page" },
              { value: "yatra", label: "Yatra page" },
            ],
          },
          { name: "sort_order", label: "Sort order", type: "number" },
          { name: "is_published", label: "Published", type: "toggle" },
        ],
      },
    ],
  },

  blog: {
    key: "blog",
    title: "Blog",
    singular: "post",
    description: "Travel guides and stories. Good for search traffic.",
    searchPlaceholder: "Search title or category",
    rowTitle: (r) => s(r.title),
    wide: true,
    datetimes: ["published_at"],
    columns: [
      {
        header: "Post",
        render: (r) => (
          <div className="flex items-center gap-3">
            {thumb(r.cover_image)}
            <div className="min-w-0">
              <p className="max-w-md truncate font-semibold text-ink-900">{s(r.title)}</p>
              <p className="text-xs text-ink-500">
                {label(s(r.category))} · {String(r.reading_minutes ?? 0)} min read
              </p>
            </div>
          </div>
        ),
      },
      { header: "Author", render: (r) => s(r.author_name) },
      { header: "Published", render: (r) => (r.published_at ? fmtDate(s(r.published_at)) : "–") },
      { header: "Status", render: (r) => published(r) },
    ],
    defaults: {
      title: "", slug: "", excerpt: "", content: "", cover_image: "", category: "travel-tips", tags: [], author_name: "Hanumant Holidays",
      reading_minutes: 4, published_at: "", related_package_slugs: [], is_published: false, seo_title: "", seo_description: "", og_image_url: "",
    },
    groups: [
      {
        fields: [
          { name: "title", label: "Title", type: "text", required: true, wide: true },
          { name: "slug", label: "URL slug", type: "slug", hint: "Leave empty to create it from the title." },
          {
            name: "category",
            label: "Category",
            type: "select",
            options: [
              { value: "travel-tips", label: "Travel tips" },
              { value: "destinations", label: "Destination guides" },
              { value: "yatra", label: "Yatra" },
              { value: "honeymoon", label: "Honeymoon" },
              { value: "about-us", label: "About us" },
            ],
          },
          { name: "excerpt", label: "Excerpt", type: "textarea", rows: 2, maxLength: 500, wide: true, hint: "Shown on the blog list and in search results." },
          { name: "cover_image", label: "Cover image", type: "image", wide: true },
          { name: "content", label: "Content", type: "html", wide: true, hint: "Headings, paragraphs, lists and links. Scripts and styles are removed on save." },
        ],
      },
      {
        title: "Details",
        fields: [
          { name: "author_name", label: "Author", type: "text" },
          { name: "reading_minutes", label: "Reading time (minutes)", type: "number", min: 1, max: 120 },
          { name: "tags", label: "Tags", type: "tags", wide: true },
          { name: "related_package_slugs", label: "Related packages", type: "packageSlugs", wide: true, hint: "Shown at the end of the post." },
          { name: "published_at", label: "Publish date", type: "datetime", hint: "Leave empty to use the time you publish." },
          { name: "is_published", label: "Published", type: "toggle" },
        ],
      },
      SEO,
    ],
  },

  banners: {
    key: "banners",
    title: "Banners",
    singular: "banner",
    description: "Promotions on the home page hero and the offers page, with optional start and end dates.",
    searchPlaceholder: "Search banners",
    rowTitle: (r) => s(r.title),
    datetimes: ["starts_at", "ends_at"],
    columns: [
      {
        header: "Banner",
        render: (r) => (
          <div className="flex items-center gap-3">
            {thumb(r.image)}
            <div>
              <p className="font-semibold text-ink-900">{s(r.title)}</p>
              <p className="max-w-sm truncate text-xs text-ink-500">{s(r.subtitle)}</p>
            </div>
          </div>
        ),
      },
      { header: "Placement", render: (r) => <Badge tone="blue">{label(s(r.placement))}</Badge> },
      {
        header: "Runs",
        render: (r) => <span className="text-xs">{r.starts_at || r.ends_at ? `${r.starts_at ? fmtStamp(s(r.starts_at)) : "Now"} → ${r.ends_at ? fmtStamp(s(r.ends_at)) : "no end"}` : "Always"}</span>,
      },
      { header: "Status", render: (r) => published(r) },
    ],
    defaults: { title: "", subtitle: "", image: "", cta_text: "", cta_url: "", placement: "offers_page", starts_at: "", ends_at: "", is_published: true, sort_order: 0 },
    groups: [
      {
        fields: [
          { name: "title", label: "Title", type: "text", required: true, wide: true },
          { name: "subtitle", label: "Subtitle", type: "text", wide: true },
          { name: "image", label: "Image", type: "image", wide: true, hint: "Wide landscape image, at least 1600 px." },
          { name: "cta_text", label: "Button text", type: "text", placeholder: "View offer" },
          { name: "cta_url", label: "Button link", type: "text", placeholder: "/tours?theme=honeymoon" },
          { name: "placement", label: "Placement", type: "select", options: [{ value: "home_hero", label: "Home page hero" }, { value: "offers_page", label: "Offers page" }] },
          { name: "sort_order", label: "Sort order", type: "number" },
          { name: "starts_at", label: "Starts", type: "datetime", hint: "Empty = immediately" },
          { name: "ends_at", label: "Ends", type: "datetime", hint: "Empty = no end" },
          { name: "is_published", label: "Published", type: "toggle" },
        ],
      },
    ],
  },

  coupons: {
    key: "coupons",
    title: "Coupons",
    singular: "coupon",
    description: "Discount codes customers can apply when booking online.",
    searchPlaceholder: "Search code",
    rowTitle: (r) => s(r.code),
    datetimes: ["valid_from", "valid_to"],
    columns: [
      {
        header: "Code",
        render: (r) => (
          <div>
            <p className="font-mono font-bold text-ink-900">{s(r.code)}</p>
            <p className="max-w-xs truncate text-xs text-ink-500">{s(r.description)}</p>
          </div>
        ),
      },
      {
        header: "Discount",
        render: (r) => (
          <span className="font-semibold">
            {r.discount_type === "percent" ? `${String(r.value)}%` : rupees(Number(r.value))}
            {r.max_discount ? <span className="block text-xs font-normal text-ink-500">up to {rupees(Number(r.max_discount))}</span> : null}
          </span>
        ),
      },
      { header: "Used", render: (r) => `${String(r.used_count ?? 0)}${r.usage_limit ? ` / ${String(r.usage_limit)}` : ""}`, className: "tabular-nums" },
      { header: "Valid until", render: (r) => (r.valid_to ? fmtDate(s(r.valid_to)) : "No end") },
      { header: "Status", render: (r) => (r.is_active ? <Badge tone="green">● Active</Badge> : <Badge>Off</Badge>) },
    ],
    defaults: {
      code: "", description: "", discount_type: "percent", value: 5, max_discount: null, min_amount: 0, valid_from: "", valid_to: "",
      usage_limit: null, applicable_package_ids: [], is_active: true,
    },
    groups: [
      {
        fields: [
          { name: "code", label: "Code", type: "text", required: true, uppercase: true, placeholder: "DIWALI10", hint: "Letters, numbers, - and _" },
          { name: "is_active", label: "Active", type: "toggle" },
          { name: "description", label: "Description", type: "text", wide: true, placeholder: "10% off Diwali departures" },
          { name: "discount_type", label: "Type", type: "select", options: [{ value: "percent", label: "Percentage" }, { value: "flat", label: "Flat amount (₹)" }] },
          { name: "value", label: "Value", type: "number", required: true, min: 1, hint: "Percent or rupees" },
          { name: "max_discount", label: "Maximum discount (₹)", type: "number", nullable: true, hint: "Optional cap for percentage coupons" },
          { name: "min_amount", label: "Minimum booking (₹)", type: "number", min: 0 },
          { name: "valid_from", label: "Valid from", type: "datetime" },
          { name: "valid_to", label: "Valid until", type: "datetime" },
          { name: "usage_limit", label: "Total uses allowed", type: "number", nullable: true, hint: "Empty = unlimited" },
          { name: "applicable_package_ids", label: "Only for these packages", type: "packages", wide: true, hint: "Leave empty for all packages." },
        ],
      },
    ],
  },
};
