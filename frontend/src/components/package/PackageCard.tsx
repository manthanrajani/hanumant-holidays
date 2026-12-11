import { BedDouble, Bus, CalendarDays, Camera, Plane, Star, Utensils } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { ViewTransition } from "react";
import type { PackageCard as Card } from "@/lib/types";
import { cn, discountPercent, emiFrom, formatDate, formatINR, unsplash } from "@/lib/utils";
import { WishlistButton } from "./WishlistButton";
import { CardWhatsApp } from "./CardWhatsApp";

const incIcons = [
  { key: "flights", Icon: Plane, label: "Flights" },
  { key: "hotel", Icon: BedDouble, label: "Hotel" },
  { key: "meals", Icon: Utensils, label: "Meals" },
  { key: "transfers", Icon: Bus, label: "Transfers" },
  { key: "sightseeing", Icon: Camera, label: "Sightseeing" },
] as const;

const typeLabel: Record<Card["tour_type"], string> = {
  group: "Group tour",
  private: "Private tour",
  customisable: "Customisable",
};

export function PackageCard({ p, morph, className, sizes }: { p: Card; morph?: boolean; className?: string; sizes?: string }) {
  const off = discountPercent(p.base_price, p.original_price);
  const img = (
    <div className="relative aspect-[16/11] overflow-hidden">
      <Image
        src={unsplash(p.image, 800, 60)}
        alt={p.title}
        fill
        sizes={sizes ?? "(min-width: 1280px) 400px, (min-width: 768px) 45vw, 90vw"}
        className="object-cover transition-transform duration-[1.2s] ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-[1.07]"
      />
    </div>
  );

  return (
    <article
      className={cn(
        "group relative flex h-full flex-col overflow-hidden rounded-[var(--radius-card)] bg-white shadow-soft ring-1 ring-navy-900/5 transition-all duration-500 ease-[cubic-bezier(.22,1,.36,1)] hover:-translate-y-1.5 hover:shadow-lift",
        className,
      )}
    >
      <div className="relative">
        {morph ? (
          <ViewTransition name={`pkg-${p.slug}`} share="morph" default="none">
            {img}
          </ViewTransition>
        ) : (
          img
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-navy-950/60 via-transparent to-navy-950/10" />
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          {p.is_bestseller && (
            <span className="rounded-full bg-saffron-600 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-white shadow">Bestseller</span>
          )}
          {off > 0 && <span className="rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-teal-700 shadow">{off}% OFF</span>}
        </div>
        <WishlistButton slug={p.slug} className="absolute right-3 top-3 z-10" />
        <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between text-white">
          <span className="rounded-full bg-navy-950/60 px-3 py-1 text-xs font-semibold backdrop-blur-md">
            {p.duration_days} Days · {p.duration_nights} Nights
          </span>
          {p.rating_count > 0 ? (
            <span className="flex items-center gap-1 rounded-full bg-navy-950/60 px-2.5 py-1 text-xs font-semibold backdrop-blur-md">
              <Star className="size-3.5 fill-gold-400 text-gold-400" /> {p.rating}
              <span className="font-normal text-white/70">({p.rating_count})</span>
            </span>
          ) : (
            <span className="rounded-full bg-saffron-600 px-2.5 py-1 text-xs font-semibold">New</span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-saffron-600">
          {typeLabel[p.tour_type]}
          {p.meal_plan === "veg_jain" && <span className="text-teal-700"> · Veg & Jain</span>}
        </p>
        <h3 className="font-display mt-1.5 text-[1.3rem] font-semibold leading-snug text-navy-900">
          <Link href={`/tours/${p.slug}`} className="after:absolute after:inset-0 after:content-['']">
            {p.title}
          </Link>
        </h3>
        <p className="mt-1.5 line-clamp-1 text-sm text-ink-500">{p.route.join(" · ")}</p>

        <ul className="mt-4 flex items-center gap-3 border-y border-dashed border-sand-200 py-3" aria-label="Inclusions">
          {incIcons.map(({ key, Icon, label }) => {
            const on = p.includes[key];
            return (
              <li key={key} className={cn("flex flex-1 flex-col items-center gap-1 text-[10px] font-medium", on ? "text-navy-700" : "text-ink-500 line-through")}>
                <Icon className="size-[18px]" aria-hidden />
                {label}
              </li>
            );
          })}
        </ul>

        {p.next_departure && (
          <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-700">
            <CalendarDays className="size-3.5 text-teal-600" /> Next: {formatDate(p.next_departure, true)}
            {p.seats_left != null && p.seats_left <= 6 && (
              <span className="ml-auto rounded-full bg-red-50 px-2 py-0.5 font-semibold text-red-700">Only {p.seats_left} seats left</span>
            )}
          </p>
        )}

        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <div>
            {p.original_price && <p className="text-sm text-ink-500 line-through">{formatINR(p.original_price)}</p>}
            <p className="text-2xl font-bold leading-none text-navy-900">{formatINR(p.base_price)}</p>
            <p className="mt-1 text-[11px] text-ink-500">
              {p.price_unit === "per_couple" ? "per couple" : "per person · twin sharing"} · EMI {formatINR(emiFrom(p.base_price))}/mo
            </p>
          </div>
          <CardWhatsApp title={p.title} />
        </div>
      </div>
    </article>
  );
}

export function PackageCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-[var(--radius-card)] bg-white shadow-soft">
      <div className="skeleton aspect-[16/11]" />
      <div className="space-y-3 p-5">
        <div className="skeleton h-3 w-24 rounded" />
        <div className="skeleton h-6 w-3/4 rounded" />
        <div className="skeleton h-4 w-1/2 rounded" />
        <div className="skeleton h-12 w-full rounded" />
        <div className="skeleton h-8 w-32 rounded" />
      </div>
    </div>
  );
}
