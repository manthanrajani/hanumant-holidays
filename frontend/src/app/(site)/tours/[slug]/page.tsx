import { BedDouble, CalendarDays, Check, Clock, MapPin, Star, Utensils, X } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EnquireButton } from "@/components/forms/EnquireButton";
import { Breadcrumbs } from "@/components/layout/PageHero";
import { Reveal } from "@/components/motion/Reveal";
import { BookingWidget, MobileBookBar } from "@/components/package/BookingWidget";
import { Gallery } from "@/components/package/Gallery";
import { Itinerary } from "@/components/package/Itinerary";
import { PackageCard } from "@/components/package/PackageCard";
import { SectionTabs } from "@/components/package/SectionTabs";
import { WishlistButton } from "@/components/package/WishlistButton";
import { Carousel } from "@/components/ui/Carousel";
import { FaqAccordion } from "@/components/ui/FaqAccordion";
import { Stars } from "@/components/ui/Stars";
import { getAllPackageSlugs, getPackage, getSimilarPackages, getTestimonials } from "@/lib/api";
import { site } from "@/lib/site";
import { cn, formatDate, formatINR, unsplash } from "@/lib/utils";

export async function generateStaticParams() {
  const slugs = await getAllPackageSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/tours/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const p = await getPackage(slug);
  if (!p) notFound();
  return {
    title: `${p.title} – ${p.duration_days}D/${p.duration_nights}N from ${formatINR(p.base_price)}`,
    description: p.summary,
    alternates: { canonical: `/tours/${p.slug}` },
    openGraph: { title: p.title, description: p.summary, images: [{ url: unsplash(p.images[0], 1200), width: 1200, height: 630 }] },
  };
}

const sections = [
  { id: "overview", label: "Overview" },
  { id: "itinerary", label: "Itinerary" },
  { id: "inclusions", label: "Inclusions" },
  { id: "hotels", label: "Hotels" },
  { id: "dates", label: "Dates & prices" },
  { id: "policies", label: "Policies" },
  { id: "reviews", label: "Reviews" },
  { id: "faq", label: "FAQ" },
];

function H2({ children }: { children: React.ReactNode }) {
  return <h2 className="font-display mb-6 text-[1.9rem] font-semibold text-navy-900">{children}</h2>;
}

async function PackageDetail({ params }: { params: PageProps<"/tours/[slug]">["params"] }) {
  const { slug } = await params;
  const [p, similar, testimonials] = await Promise.all([getPackage(slug), getSimilarPackages(slug), getTestimonials()]);
  if (!p) notFound();

  const reviews = [...testimonials.filter((t) => t.tour === p.title), ...testimonials.filter((t) => t.tour !== p.title)].slice(0, 3);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": ["TouristTrip", "Product"],
    name: p.title,
    description: p.summary,
    image: p.images.map((i) => unsplash(i, 1200)),
    sku: p.code,
    brand: { "@type": "Brand", name: site.name },
    itinerary: { "@type": "ItemList", itemListElement: p.itinerary.map((d) => ({ "@type": "ListItem", position: d.day, name: d.title })) },
    ...(p.rating_count > 0 && { aggregateRating: { "@type": "AggregateRating", ratingValue: p.rating, reviewCount: p.rating_count } }),
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "INR",
      lowPrice: Math.min(...p.departures.map((d) => d.price_twin)),
      highPrice: Math.max(...p.departures.map((d) => d.price_single)),
      offerCount: p.departures.length,
      availability: "https://schema.org/InStock",
    },
  };

  return (
    <>
      {/* Header band */}
      <section className="relative isolate bg-navy-950 pb-40 pt-32 text-white md:pt-40">
        <div className="absolute inset-0 -z-10 overflow-hidden">
          <Image src={unsplash(p.images[0], 400, 40)} alt="" fill sizes="100vw" className="scale-110 object-cover opacity-30 blur-2xl" />
          <div className="absolute inset-0 bg-gradient-to-b from-navy-950/60 to-navy-950" />
        </div>
        <div className="container-x">
          <Breadcrumbs
            light
            items={[
              { label: "Home", href: "/" },
              { label: "Tours", href: "/tours" },
              { label: p.title },
            ]}
          />
          <div className="mt-5 flex flex-wrap items-start justify-between gap-6">
            <div className="max-w-3xl">
              <div className="flex flex-wrap gap-2 text-xs font-bold uppercase tracking-wider">
                <span className="rounded-full bg-saffron-600 px-3 py-1">{p.tour_type === "group" ? "Group tour" : "Private tour"}</span>
                {p.is_bestseller && <span className="rounded-full bg-white/10 px-3 py-1 ring-1 ring-white/20">Bestseller</span>}
                <span className="rounded-full bg-white/10 px-3 py-1 ring-1 ring-white/20">Code {p.code}</span>
              </div>
              <h1 className="mt-4 text-[clamp(2rem,1.3rem+3vw,3.8rem)] font-semibold leading-[1.05] text-balance">{p.title}</h1>
              <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-white/80">
                {p.rating_count > 0 && (
                  <span className="flex items-center gap-1.5">
                    <Star className="size-4 fill-gold-400 text-gold-400" /> <b className="text-white">{p.rating}</b> ({p.rating_count} reviews)
                  </span>
                )}
                <span className="flex items-center gap-1.5">
                  <Clock className="size-4 text-saffron-400" /> {p.duration_days} Days / {p.duration_nights} Nights
                </span>
                <span className="flex items-center gap-1.5">
                  <MapPin className="size-4 text-saffron-400" /> {p.route.join(" → ")}
                </span>
              </div>
            </div>
            <WishlistButton slug={p.slug} className="size-12" />
          </div>
        </div>
      </section>

      <div className="container-x relative -mt-32">
        <div className="relative">
          <Gallery images={p.images} title={p.title} slug={p.slug} />
        </div>
      </div>

      <div className="container-x grid gap-10 pb-28 pt-10 lg:grid-cols-[1fr_380px] lg:pb-20">
        <div className="min-w-0 space-y-16">
          <SectionTabs sections={sections} />

          <section id="overview" className="scroll-mt-40">
            <H2>Overview</H2>
            <p className="text-lg leading-relaxed text-ink-700">{p.summary}</p>
            <div className="mt-8 grid gap-4 sm:grid-cols-3">
              {[
                { Icon: Clock, k: "Duration", v: `${p.duration_days} Days / ${p.duration_nights} Nights` },
                { Icon: MapPin, k: "Starts from", v: p.start_city },
                { Icon: Utensils, k: "Meals", v: p.meal_plan === "veg_jain" ? "Pure veg & Jain" : p.meal_plan === "veg" ? "Pure vegetarian" : "Veg & non-veg" },
              ].map(({ Icon, k, v }) => (
                <div key={k} className="rounded-2xl bg-white p-5 shadow-soft ring-1 ring-navy-900/5">
                  <Icon className="size-5 text-saffron-500" />
                  <p className="mt-3 text-xs font-bold uppercase tracking-wider text-ink-500">{k}</p>
                  <p className="mt-1 font-semibold text-navy-900">{v}</p>
                </div>
              ))}
            </div>
            <h3 className="font-display mt-10 text-xl font-semibold text-navy-900">Tour highlights</h3>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {p.highlights.map((h) => (
                <li key={h} className="flex items-start gap-3 rounded-xl bg-saffron-50 p-4 text-navy-900">
                  <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-saffron-500 text-white">
                    <Check className="size-3.5" />
                  </span>
                  {h}
                </li>
              ))}
            </ul>
          </section>

          <section id="itinerary" className="scroll-mt-40">
            <H2>Day-wise itinerary</H2>
            <Itinerary days={p.itinerary} />
          </section>

          <section id="inclusions" className="scroll-mt-40">
            <H2>What&apos;s included</H2>
            <div className="grid gap-5 md:grid-cols-2">
              <div className="rounded-3xl bg-white p-6 shadow-soft ring-1 ring-navy-900/5">
                <p className="mb-4 font-semibold text-teal-700">Inclusions</p>
                <ul className="space-y-3">
                  {p.inclusions.map((x) => (
                    <li key={x} className="flex gap-3 text-ink-700">
                      <Check className="mt-0.5 size-5 shrink-0 text-teal-600" /> {x}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-3xl bg-white p-6 shadow-soft ring-1 ring-navy-900/5">
                <p className="mb-4 font-semibold text-red-600">Exclusions</p>
                <ul className="space-y-3">
                  {p.exclusions.map((x) => (
                    <li key={x} className="flex gap-3 text-ink-700">
                      <X className="mt-0.5 size-5 shrink-0 text-red-500" /> {x}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          <section id="hotels" className="scroll-mt-40">
            <H2>Hotels you&apos;ll stay in</H2>
            <div className="grid gap-4 sm:grid-cols-2">
              {p.hotels.map((h) => (
                <div key={h.city + h.name} className="flex items-center gap-4 rounded-2xl bg-white p-5 shadow-soft ring-1 ring-navy-900/5">
                  <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-navy-50 text-navy-700">
                    <BedDouble className="size-5" />
                  </span>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-ink-500">
                      {h.city} · {h.nights} {h.nights > 1 ? "nights" : "night"}
                    </p>
                    <p className="font-semibold text-navy-900">{h.name}</p>
                    <Stars value={h.stars} size={12} />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-3 text-sm text-ink-500">Or similar category hotels, subject to availability.</p>
          </section>

          <section id="dates" className="scroll-mt-40">
            <H2>Dates &amp; prices</H2>
            <ul className="space-y-3 sm:hidden">
              {p.departures.map((d) => (
                <li key={d.id} className={cn("rounded-2xl bg-white p-4 shadow-soft ring-1 ring-navy-900/5", d.status === "sold_out" && "opacity-50")}>
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 font-semibold text-navy-900">
                      <CalendarDays className="size-4 text-saffron-500" /> {formatDate(d.start_date)}
                    </span>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-3 py-1 text-xs font-semibold",
                        d.status === "sold_out" ? "bg-sand-100 text-ink-500" : d.status === "filling_fast" ? "bg-red-50 text-red-600" : "bg-teal-50 text-teal-700",
                      )}
                    >
                      {d.status === "sold_out" ? "Sold out" : d.status === "filling_fast" ? `Only ${d.seats_left} left` : `${d.seats_left} seats`}
                    </span>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-sand-100 pt-3 text-sm">
                    {(
                      [
                        ["Twin", d.price_twin],
                        ["Triple", d.price_triple],
                        ["Single", d.price_single],
                        ["Child", d.price_child],
                      ] as const
                    ).map(([label, price]) => (
                      <div key={label} className="flex items-baseline justify-between gap-2">
                        <dt className="text-ink-500">{label}</dt>
                        <dd className={cn("tabular-nums", label === "Twin" ? "font-semibold text-navy-900" : "text-ink-700")}>{formatINR(price)}</dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto rounded-3xl bg-white shadow-soft ring-1 ring-navy-900/5 sm:block">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="bg-sand-50 text-xs uppercase tracking-wider text-ink-500">
                  <tr>
                    <th className="px-5 py-4 font-bold">Departure</th>
                    <th className="px-5 py-4 font-bold">Twin</th>
                    <th className="px-5 py-4 font-bold">Triple</th>
                    <th className="px-5 py-4 font-bold">Single</th>
                    <th className="px-5 py-4 font-bold">Child</th>
                    <th className="px-5 py-4 font-bold">Availability</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sand-100">
                  {p.departures.map((d) => (
                    <tr key={d.id} className={cn(d.status === "sold_out" && "opacity-50")}>
                      <td className="px-5 py-4">
                        <span className="flex items-center gap-2 font-semibold text-navy-900">
                          <CalendarDays className="size-4 text-saffron-500" /> {formatDate(d.start_date)}
                        </span>
                      </td>
                      <td className="px-5 py-4 font-semibold text-navy-900">{formatINR(d.price_twin)}</td>
                      <td className="px-5 py-4">{formatINR(d.price_triple)}</td>
                      <td className="px-5 py-4">{formatINR(d.price_single)}</td>
                      <td className="px-5 py-4">{formatINR(d.price_child)}</td>
                      <td className="px-5 py-4">
                        <span
                          className={cn(
                            "rounded-full px-3 py-1 text-xs font-semibold",
                            d.status === "sold_out" ? "bg-sand-100 text-ink-500" : d.status === "filling_fast" ? "bg-red-50 text-red-600" : "bg-teal-50 text-teal-700",
                          )}
                        >
                          {d.status === "sold_out" ? "Sold out" : d.status === "filling_fast" ? `Only ${d.seats_left} left` : `${d.seats_left} seats`}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-sm text-ink-500">Prices per person in INR. 5% GST extra. Can&apos;t see a suitable date? We run private departures on any date.</p>
          </section>

          <section id="policies" className="scroll-mt-40">
            <H2>Payment &amp; cancellation</H2>
            <div className="grid gap-5 md:grid-cols-2">
              <div className="rounded-3xl bg-white p-6 shadow-soft ring-1 ring-navy-900/5">
                <p className="mb-4 font-semibold text-navy-900">Payment schedule</p>
                <ol className="space-y-3 text-ink-700">
                  <li><b className="text-navy-900">25%</b> at the time of booking</li>
                  <li><b className="text-navy-900">50%</b> 45 days before departure</li>
                  <li><b className="text-navy-900">Balance</b> 21 days before departure</li>
                </ol>
              </div>
              <div className="rounded-3xl bg-white p-6 shadow-soft ring-1 ring-navy-900/5">
                <p className="mb-4 font-semibold text-navy-900">Cancellation charges</p>
                <ul className="space-y-2 text-ink-700">
                  {[
                    ["45+ days", "Booking amount only"],
                    ["30 – 44 days", "25% of tour cost"],
                    ["15 – 29 days", "50% of tour cost"],
                    ["0 – 14 days", "100% of tour cost"],
                  ].map(([k, v]) => (
                    <li key={k} className="flex justify-between gap-4 border-b border-dashed border-sand-200 pb-2 last:border-0">
                      <span>{k}</span> <span className="font-semibold text-navy-900">{v}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          <section id="reviews" className="scroll-mt-40">
            <H2>Traveller reviews</H2>
            {p.rating_count > 0 ? (
              <div className="mb-6 flex items-center gap-6 rounded-3xl bg-navy-900 p-6 text-white">
                <p className="font-display text-5xl font-semibold">{p.rating}</p>
                <div>
                  <Stars value={p.rating} size={18} />
                  <p className="mt-1 text-sm text-white/70">Based on {p.rating_count} verified reviews</p>
                </div>
              </div>
            ) : (
              <p className="mb-6 rounded-3xl bg-sand-50 p-6 text-ink-700">This is a new tour, so there are no reviews yet. Here is what travellers say about our other trips.</p>
            )}
            <div className="grid gap-4 md:grid-cols-3">
              {reviews.map((t) => (
                <figure key={t.name} className="rounded-2xl bg-white p-5 shadow-soft ring-1 ring-navy-900/5">
                  <Stars value={t.rating} size={12} />
                  <blockquote className="mt-3 text-[0.95rem] leading-relaxed text-ink-700">&ldquo;{t.quote}&rdquo;</blockquote>
                  <figcaption className="mt-4 flex items-center gap-3">
                    <span className="relative size-9 overflow-hidden rounded-full">
                      <Image src={unsplash(t.photo, 100, 60)} alt="" fill sizes="36px" className="object-cover" />
                    </span>
                    <span className="text-sm">
                      <b className="block text-navy-900">{t.name}</b>
                      <span className="text-ink-500">{t.city}</span>
                    </span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>

          <section id="faq" className="scroll-mt-40">
            <H2>Frequently asked questions</H2>
            <FaqAccordion items={p.faqs} />
          </section>
        </div>

        <aside>
          <div data-lenis-prevent className="no-scrollbar space-y-4 lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto lg:pb-4">
            <BookingWidget slug={p.slug} title={p.title} basePrice={p.base_price} originalPrice={p.original_price} departures={p.departures} />
            <div className="rounded-3xl bg-saffron-50 p-5 text-center ring-1 ring-saffron-100">
              <p className="font-semibold text-navy-900">Want changes to this plan?</p>
              <p className="mt-1 text-sm text-ink-700">Add days, upgrade hotels or change dates.</p>
              <EnquireButton label="Customise this tour" variant="navy" className="mt-4 w-full" prefill={{ package_slug: p.slug, title: p.title, message: "I'd like to customise this tour: " }} />
            </div>
          </div>
        </aside>
      </div>

      {similar.length > 0 && (
        <section className="section bg-white">
          <div className="container-x">
            <Reveal>
              <p className="eyebrow">You may also like</p>
              <h2 className="h-section mb-10 mt-3">Similar holidays</h2>
            </Reveal>
            <Carousel label="Similar packages">
              {similar.map((s) => (
                <PackageCard key={s.slug} p={s} />
              ))}
            </Carousel>
          </div>
        </section>
      )}

      <MobileBookBar basePrice={p.base_price} originalPrice={p.original_price} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <p className="sr-only">
        <Link href="/tours">Back to all tours</Link>
      </p>
    </>
  );
}

function DetailSkeleton() {
  return (
    <div>
      <div className="bg-navy-950 pb-40 pt-40">
        <div className="container-x space-y-4">
          <div className="h-4 w-48 rounded bg-white/10" />
          <div className="h-12 w-2/3 rounded bg-white/10" />
          <div className="h-5 w-1/2 rounded bg-white/10" />
        </div>
      </div>
      <div className="container-x -mt-32">
        <div className="skeleton h-[520px] rounded-[1.75rem]" />
      </div>
    </div>
  );
}

export default function PackagePage(props: PageProps<"/tours/[slug]">) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <PackageDetail params={props.params} />
    </Suspense>
  );
}
