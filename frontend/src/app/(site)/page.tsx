import { ArrowRight, Helicopter, ShieldCheck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { CtaBand } from "@/components/home/CtaBand";
import { DestinationTile } from "@/components/home/DestinationTile";
import { GroupDepartures } from "@/components/home/GroupDepartures";
import { Hero } from "@/components/home/Hero";
import { HowItWorks } from "@/components/home/HowItWorks";
import { SearchCard } from "@/components/home/SearchCard";
import { StatsStrip } from "@/components/home/StatsStrip";
import { Testimonials } from "@/components/home/Testimonials";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/Reveal";
import { PackageCard } from "@/components/package/PackageCard";
import { buttonClass } from "@/components/ui/button";
import { Carousel } from "@/components/ui/Carousel";
import { FaqAccordion } from "@/components/ui/FaqAccordion";
import { iconMap } from "@/components/ui/icons";
import { SectionHeading } from "@/components/ui/SectionHeading";
import {
  getDestinations,
  getFeaturedPackages,
  getGroupDepartures,
  getHomeFaqs,
  getSearchIndex,
  getSiteSettings,
  getTestimonials,
  getThemes,
} from "@/lib/api";
import { whyUs } from "@/lib/data/content";
import { formatINR, unsplash } from "@/lib/utils";

/** First tile is large, the next four fill a 2×2 block, and the rest share the final row of four columns. */
function bentoClass(i: number, n: number) {
  if (i === 0) return "col-span-2 row-span-2";
  if (i < 5) return "";
  const rest = n - 5;
  if (rest === 1) return "col-span-2 md:col-span-4";
  if (rest === 2 || (rest === 3 && i === 5)) return "col-span-2";
  return "";
}

function themeHref(slug: string) {
  if (slug === "pilgrimage") return "/yatra";
  if (slug === "honeymoon") return "/honeymoon";
  return `/tours?theme=${slug}`;
}

export default async function HomePage() {
  const site = await getSiteSettings();
  const [
    featured,
    destinations,
    searchIndex,
    themes,
    testimonials,
    faqs,
    groupDeps,
  ] = await Promise.all([
    getFeaturedPackages(),
    getDestinations(),
    getSearchIndex(),
    getThemes(),
    getTestimonials(),
    getHomeFaqs(),
    getGroupDepartures(),
  ]);

  const india = destinations.filter((d) => d.region === "india");
  const intl = destinations.filter((d) => d.region === "international");
  // Domestic destinations in the admin's order (Kashmir, Ladakh, Himachal, ...).
  const bento = india.slice(0, 8);
  const fm = featured.featured_of_month;

  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.question,
      acceptedAnswer: { "@type": "Answer", text: f.answer },
    })),
  };

  return (
    <>
      <Hero>
        <SearchCard index={searchIndex} />
      </Hero>

      <StatsStrip />

      {/* Trending */}
      <section className="section">
        <div className="container-x">
          <SectionHeading
            eyebrow="Trending now"
            title="Holidays everyone is"
            script="loving"
            subtitle="Our most-booked packages this season, with transparent prices and handpicked stays."
            action={
              <Link href="/tours" className={buttonClass("outline", "md")}>
                View all tours <ArrowRight className="size-4" />
              </Link>
            }
          />
          <Carousel label="Trending packages">
            {featured.trending.map((p) => (
              <PackageCard key={p.slug} p={p} />
            ))}
          </Carousel>
        </div>
      </section>

      {/* Domestic destinations bento */}
      <section className="section bg-white">
        <div className="container-x">
          <SectionHeading
            eyebrow="Domestic holidays"
            title="From the Himalayas to the"
            script="backwaters"
            action={
              <Link
                href="/destinations?region=india"
                className={buttonClass("outline", "md")}
              >
                All domestic destinations <ArrowRight className="size-4" />
              </Link>
            }
          />
          <Stagger className="grid auto-rows-[200px] grid-cols-2 gap-4 md:auto-rows-[230px] md:grid-cols-4 md:gap-5">
            {bento.map((d, i) => (
              <StaggerItem key={d.slug} className={bentoClass(i, bento.length)}>
                <DestinationTile
                  slug={d.slug}
                  name={d.name}
                  area={d.area}
                  image={d.image}
                  count={d.package_count}
                  fromPrice={d.from_price}
                  big={i === 0}
                  sizes={
                    i === 0
                      ? "(min-width: 768px) 50vw, 100vw"
                      : "(min-width: 768px) 25vw, 50vw"
                  }
                  className="h-full"
                />
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </section>

      {/* Themes */}
      <section className="section pb-0">
        <div className="container-x">
          <SectionHeading
            eyebrow="Travel your way"
            title="Pick a theme, we'll do the rest"
            align="center"
          />
          <Stagger className="flex flex-wrap justify-center gap-3" gap={0.05}>
            {themes.map((t) => {
              const Icon = iconMap[t.icon] ?? iconMap.Heart;
              return (
                <StaggerItem key={t.slug}>
                  <Link
                    href={themeHref(t.slug)}
                    className="group flex items-center gap-3 rounded-full bg-white py-2 pl-2 pr-6 shadow-soft ring-1 ring-navy-900/5 transition hover:-translate-y-1 hover:shadow-lift"
                  >
                    <span className="grid size-11 place-items-center rounded-full bg-saffron-50 text-saffron-600 transition group-hover:bg-saffron-500 group-hover:text-white">
                      <Icon className="size-5" />
                    </span>
                    <span className="font-semibold text-navy-900">
                      {t.name}
                    </span>
                  </Link>
                </StaggerItem>
              );
            })}
          </Stagger>
        </div>
      </section>

      {/* Featured of the month */}
      {fm && (
        <section className="section">
          <div className="container-x">
            <Reveal className="relative isolate grid overflow-hidden rounded-[2rem] bg-navy-900 text-white lg:grid-cols-2">
              <div className="relative min-h-72 lg:min-h-[520px]">
                <Image
                  src={unsplash(fm.image, 1200)}
                  alt={fm.title}
                  fill
                  sizes="(min-width: 1024px) 50vw, 100vw"
                  className="object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-navy-900/80 to-transparent lg:bg-gradient-to-r lg:from-transparent lg:to-navy-900" />
              </div>
              <div className="relative flex flex-col justify-center p-8 md:p-12 lg:p-14">
                <span className="w-fit rounded-full bg-saffron-600 px-4 py-1.5 text-xs font-bold uppercase tracking-[0.14em]">
                  Tour of the month
                </span>
                <h2 className="mt-5 text-[clamp(2rem,1.4rem+2vw,3rem)] font-semibold leading-tight">
                  {fm.title}
                </h2>
                <p className="mt-3 text-white/70">{fm.route.join(" → ")}</p>
                <div className="mt-8 grid grid-cols-3 gap-4 border-y border-white/10 py-6">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-white/50">
                      Duration
                    </p>
                    <p className="mt-1 text-lg font-semibold">
                      {fm.duration_days}D / {fm.duration_nights}N
                    </p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wider text-white/50">
                      Rating
                    </p>
                    <p className="mt-1 text-lg font-semibold">{fm.rating_count > 0 ? `★ ${fm.rating}` : "New tour"}</p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wider text-white/50">
                      From
                    </p>
                    <p className="mt-1 text-lg font-semibold">
                      {formatINR(fm.base_price)}
                      {fm.original_price && (
                        <span className="block text-sm font-normal text-white/50 line-through sm:ml-2 sm:inline">
                          {formatINR(fm.original_price)}
                        </span>
                      )}
                    </p>
                  </div>
                </div>
                <div className="mt-8 flex flex-wrap gap-3">
                  <Link
                    href={`/tours/${fm.slug}`}
                    className={buttonClass("primary", "lg")}
                  >
                    View itinerary <ArrowRight className="size-5" />
                  </Link>
                </div>
              </div>
            </Reveal>
          </div>
        </section>
      )}

      {/* How it works */}
      <section className="section bg-white">
        <div className="container-x">
          <SectionHeading
            eyebrow="How it works"
            title="Your journey in"
            script="four easy steps"
            align="center"
          />
          <HowItWorks />
        </div>
      </section>

      {/* International */}
      <section className="section">
        <div className="container-x">
          <SectionHeading
            eyebrow="Beyond borders"
            title="International holidays with an"
            script="Indian touch"
            subtitle="Flights, visas and Indian meals taken care of, so you just enjoy the view."
            action={
              <Link
                href="/destinations?region=international"
                className={buttonClass("outline", "md")}
              >
                All countries <ArrowRight className="size-4" />
              </Link>
            }
          />
          <Stagger className="grid grid-cols-2 gap-4 md:grid-cols-4 md:gap-5">
            {intl.slice(0, 8).map((d) => (
              <StaggerItem key={d.slug}>
                <DestinationTile
                  slug={d.slug}
                  name={d.name}
                  area={d.area}
                  image={d.image}
                  count={d.package_count}
                  fromPrice={d.from_price}
                  className="aspect-[3/4]"
                />
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </section>

      {/* Group departures */}
      <section className="section bg-sand-100">
        <div className="container-x">
          <SectionHeading
            eyebrow="Fixed departures"
            title="Upcoming group tours"
            subtitle="Travel with like-minded families, a dedicated tour manager and our own Maharaj. Seats fill fast."
            action={
              <Link
                href="/group-tours"
                className={buttonClass("outline", "md")}
              >
                Full calendar <ArrowRight className="size-4" />
              </Link>
            }
          />
          <GroupDepartures departures={groupDeps} />
        </div>
      </section>

      {/* Why us */}
      <section className="section relative overflow-hidden bg-navy-950 text-white">
        <div className="pointer-events-none absolute -right-40 top-0 size-[600px] rounded-full bg-saffron-500/10 blur-3xl" />
        <div className="container-x relative">
          <SectionHeading
            eyebrow="Why Hanumant Holidays"
            title="Travel with people who"
            script="truly care"
            dark
            align="center"
          />
          <Stagger className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {whyUs.map((w) => {
              const Icon = iconMap[w.icon];
              return (
                <StaggerItem key={w.title}>
                  <div className="group h-full rounded-3xl bg-white/[0.04] p-7 ring-1 ring-white/10 transition duration-500 hover:-translate-y-1 hover:bg-white/[0.07] hover:ring-saffron-400/40">
                    <span className="grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-saffron-400 to-saffron-600 text-white shadow-lg transition-transform duration-500 group-hover:rotate-[-8deg] group-hover:scale-110">
                      <Icon className="size-6" />
                    </span>
                    <h3 className="font-display mt-6 text-xl font-semibold">
                      {w.title}
                    </h3>
                    <p className="mt-2 leading-relaxed text-white/65">
                      {w.body}
                    </p>
                  </div>
                </StaggerItem>
              );
            })}
          </Stagger>
        </div>
      </section>

      {/* Yatra spotlight */}
      <section className="section">
        <div className="container-x">
          <SectionHeading
            eyebrow="Sacred journeys"
            title="Yatras planned with"
            script="shraddha"
            subtitle="Comfortable stays, satvik food, darshan assistance and helicopter options. Ideal for senior citizens."
            action={
              <Link href="/yatra" className={buttonClass("outline", "md")}>
                All yatras <ArrowRight className="size-4" />
              </Link>
            }
          />
          <div className="grid gap-5 md:grid-cols-3">
            {featured.yatra.map((p) => (
              <Reveal key={p.slug}>
                <PackageCard p={p} sizes="(min-width: 768px) 33vw, 90vw" />
              </Reveal>
            ))}
          </div>
          <Reveal className="mt-6 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 rounded-2xl bg-saffron-50 px-6 py-4 text-sm font-medium text-navy-900">
            <span className="flex items-center gap-2">
              <Helicopter className="size-5 text-saffron-600" /> Kedarnath
              helicopter bookings
            </span>
            <span className="flex items-center gap-2">
              <ShieldCheck className="size-5 text-saffron-600" /> Doctor on call
              &amp; oxygen support
            </span>
            <span className="flex items-center gap-2">
              <iconMap.Leaf className="size-5 text-saffron-600" /> Pure satvik
              &amp; Jain meals
            </span>
          </Reveal>
        </div>
      </section>

      {/* Testimonials */}
      <section className="section overflow-hidden bg-white">
        <div className="container-x">
          <SectionHeading
            eyebrow="Traveller stories"
            title={`Rated ${site.googleRating}★ by our`}
            script="travel family"
            align="center"
            subtitle={`${site.googleReviews.toLocaleString("en-IN")}+ verified Google reviews from travellers across India.`}
          />
        </div>
        <Testimonials items={testimonials} />
      </section>

      {/* Accreditations */}
      <section
        aria-label="Accreditations"
        className="border-y border-sand-200 bg-sand-50 py-10"
      >
        <div className="container-x flex flex-wrap items-center justify-center gap-x-12 gap-y-6">
          <p className="w-full text-center text-xs font-bold uppercase tracking-[0.2em] text-ink-700 md:w-auto">
            Recognised &amp; trusted by
          </p>
          {site.accreditations.map((a) => (
            <span
              key={a}
              className="font-display text-xl font-semibold tracking-wide text-navy-900/60 transition hover:text-navy-900"
            >
              {a}
            </span>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="section">
        <div className="container-x grid gap-12 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <SectionHeading
              eyebrow="Good to know"
              title="Questions? We've got"
              script="answers"
            />
            <Reveal className="-mt-4 text-ink-700">
              <p>Still curious? Our experts are a message away.</p>
              <Link
                href="/contact"
                className="mt-4 inline-flex items-center gap-2 font-semibold text-saffron-600 hover:underline"
              >
                Contact us <ArrowRight className="size-4" />
              </Link>
            </Reveal>
          </div>
          <Reveal>
            <FaqAccordion items={faqs} />
          </Reveal>
        </div>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }}
        />
      </section>

      <CtaBand />
    </>
  );
}
