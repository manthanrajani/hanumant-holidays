"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { ChevronDown, Heart, Menu, Phone, Sparkles } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useEnquiry } from "@/components/forms/EnquiryContext";
import { useWishlist } from "@/components/package/WishlistContext";
import { buttonClass } from "@/components/ui/button";
import { useScrolled } from "@/lib/hooks";
import { mainNav } from "@/lib/nav";
import { cn, formatINR, unsplash } from "@/lib/utils";
import { Logo } from "./Logo";
import { MobileNav } from "./MobileNav";
import { useSite } from "@/components/layout/SiteContext";

export interface MegaDestination {
  slug: string;
  name: string;
  area: string;
  image: string;
  region: "india" | "international";
  package_count: number;
  from_price?: number | null;
}

export interface MegaFeatured {
  slug: string;
  title: string;
  image: string;
  base_price: number;
  duration_days: number;
  duration_nights: number;
}

export function Header({
  destinations,
  featured,
}: {
  destinations: MegaDestination[];
  featured?: MegaFeatured | null;
}) {
  const site = useSite();
  const scrolled = useScrolled(40);
  const pathname = usePathname();
  const [mega, setMega] = useState<"india" | "international" | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const { open } = useEnquiry();
  const { items } = useWishlist();

  // close menus on navigation
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMega(null);
    setMobileOpen(false);
  }, [pathname]);

  const solid = scrolled || mega !== null;

  const openMega = (k: "india" | "international") => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMega(k), 90);
  };
  const closeMega = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMega(null), 160);
  };

  return (
    <>
      {/* top strip */}
      <div className="relative z-50 hidden bg-navy-950 text-[0.8rem] text-white/80 md:block">
        <div className="container-x flex h-9 items-center justify-between">
          <p className="flex items-center gap-2">
            <Sparkles className="size-3.5 text-saffron-400" />
            Pure veg &amp; Jain food on all group tours · Book with just 25%
            advance
          </p>
          <div className="flex items-center gap-5">
            <a
              href={site.phoneHref}
              className="flex items-center gap-1.5 transition hover:text-white"
            >
              <Phone className="size-3.5" /> {site.phone}
            </a>
            <a
              href={`mailto:${site.email}`}
              className="transition hover:text-white"
            >
              {site.email}
            </a>
          </div>
        </div>
      </div>

      <header
        className={cn(
          "sticky top-0 z-40 -mb-[76px] transition-[background-color,box-shadow,backdrop-filter] duration-500 md:-mb-[88px]",
          solid
            ? "bg-white/85 shadow-[0_1px_0_rgb(11_42_67/0.06),0_10px_30px_-12px_rgb(11_42_67/0.18)] backdrop-blur-xl"
            : "bg-transparent",
        )}
        onMouseLeave={closeMega}
      >
        {!solid && (
          <div className="pointer-events-none absolute inset-0 -z-10 h-40 bg-gradient-to-b from-navy-950/55 to-transparent" />
        )}
        <div
          className={cn(
            "container-x flex items-center justify-between gap-4 transition-[height] duration-500",
            scrolled ? "h-[76px]" : "h-[76px] md:h-[88px]",
          )}
        >
          <Logo light={!solid} />

          <nav aria-label="Main" className="hidden items-center gap-0.5 xl:flex 2xl:gap-1">
            {mainNav.map((item) =>
              item.mega ? (
                <div
                  key={item.label}
                  onMouseEnter={() => openMega(item.mega!)}
                  onFocus={() => setMega(item.mega!)}
                >
                  <Link
                    href={item.href}
                    aria-expanded={mega === item.mega}
                    className={cn(
                      "group relative flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-2 text-[0.92rem] font-semibold transition 2xl:px-3.5",
                      solid
                        ? "text-navy-900 hover:bg-navy-900/5"
                        : "text-white hover:bg-white/10",
                    )}
                  >
                    {item.label}
                    <ChevronDown
                      className={cn(
                        "size-4 transition-transform duration-300",
                        mega === item.mega && "rotate-180",
                      )}
                    />
                  </Link>
                </div>
              ) : (
                <Link
                  key={item.label}
                  href={item.href}
                  onMouseEnter={closeMega}
                  className={cn(
                    "group relative whitespace-nowrap rounded-full px-3 py-2 text-[0.92rem] font-semibold transition 2xl:px-3.5",
                    solid
                      ? "text-navy-900 hover:bg-navy-900/5"
                      : "text-white hover:bg-white/10",
                    pathname.startsWith(item.href) && "text-saffron-500",
                  )}
                >
                  {item.label}
                  <span className="absolute inset-x-3.5 bottom-1 h-0.5 origin-left scale-x-0 rounded-full bg-saffron-500 transition-transform duration-300 group-hover:scale-x-100" />
                </Link>
              ),
            )}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/wishlist"
              aria-label={`Wishlist (${items.length})`}
              className={cn(
                "relative hidden size-11 place-items-center rounded-full transition sm:grid",
                solid
                  ? "text-navy-900 hover:bg-navy-900/5"
                  : "text-white hover:bg-white/10",
              )}
            >
              <Heart className="size-5" />
              {items.length > 0 && (
                <span className="absolute right-1 top-1 grid size-[18px] place-items-center rounded-full bg-saffron-500 text-[10px] font-bold text-white">
                  {items.length}
                </span>
              )}
            </Link>
            <button
              type="button"
              onClick={() => open()}
              className={buttonClass("primary", "md", "hidden sm:inline-flex")}
            >
              Enquire now
            </button>
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className={cn(
                "grid size-11 place-items-center rounded-full transition xl:hidden",
                solid
                  ? "text-navy-900 hover:bg-navy-900/5"
                  : "text-white hover:bg-white/10",
              )}
            >
              <Menu className="size-6" />
            </button>
          </div>
        </div>

        {/* Mega menu */}
        <AnimatePresence>
          {mega && (
            <m.div
              key="mega"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              onMouseEnter={() => clearTimeout(timer.current)}
              className="absolute inset-x-0 top-full hidden border-t border-sand-200 bg-white shadow-lift xl:block"
            >
              <div className="container-x grid grid-cols-12 gap-8 py-8">
                <div className="col-span-8">
                  <div className="mb-4 flex items-center justify-between">
                    <p className="eyebrow">
                      {mega === "india" ? "Domestic holidays" : "International holidays"}
                    </p>
                    <Link
                      href={`/destinations?region=${mega}`}
                      className="text-sm font-semibold text-navy-700 hover:text-saffron-600"
                    >
                      View all destinations →
                    </Link>
                  </div>
                  <div className="grid grid-cols-4 gap-3">
                    {destinations
                      .filter((d) => d.region === mega)
                      .slice(0, 8)
                      .map((d) => (
                        <Link
                          key={d.slug}
                          href={`/destinations/${d.slug}`}
                          className="group flex items-center gap-3 rounded-2xl p-2 transition hover:bg-sand-50"
                        >
                          <span className="relative size-14 shrink-0 overflow-hidden rounded-xl">
                            <Image
                              src={unsplash(d.image, 160, 60)}
                              alt=""
                              fill
                              sizes="56px"
                              className="object-cover transition-transform duration-500 group-hover:scale-110"
                            />
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate font-semibold text-navy-900 group-hover:text-saffron-600">
                              {d.name}
                            </span>
                            <span className="block text-xs text-ink-500">
                              {d.package_count}{" "}
                              {d.package_count === 1 ? "tour" : "tours"}
                              {d.from_price
                                ? ` · from ${formatINR(d.from_price)}`
                                : ""}
                            </span>
                          </span>
                        </Link>
                      ))}
                  </div>
                </div>
                {featured ? (
                  <Link
                    href={`/tours/${featured.slug}`}
                    className="group relative col-span-4 overflow-hidden rounded-3xl"
                  >
                    <Image
                      src={unsplash(featured.image, 700)}
                      alt=""
                      fill
                      sizes="400px"
                      className="object-cover transition-transform duration-700 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-navy-950/90 via-navy-950/30 to-transparent" />
                    <div className="relative flex h-full min-h-56 flex-col justify-end p-6 text-white">
                      <span className="mb-2 w-fit rounded-full bg-saffron-600 px-3 py-1 text-[11px] font-bold uppercase tracking-wider">
                        Tour of the month
                      </span>
                      <p className="font-display text-2xl leading-tight">
                        {featured.title}
                      </p>
                      <p className="mt-1 text-sm text-white/80">
                        {featured.duration_days}D / {featured.duration_nights}N
                        · from {formatINR(featured.base_price)} pp
                      </p>
                    </div>
                  </Link>
                ) : null}
              </div>
            </m.div>
          )}
        </AnimatePresence>
      </header>

      <MobileNav
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        onEnquire={() => open()}
      />
    </>
  );
}
