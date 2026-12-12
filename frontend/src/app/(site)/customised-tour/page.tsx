import { ArrowRight, Clock, Headset, ShieldCheck, Star } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CustomTourForm } from "@/components/forms/CustomTourForm";
import { PageHero } from "@/components/layout/PageHero";
import { CountUp } from "@/components/motion/CountUp";
import { Reveal } from "@/components/motion/Reveal";
import { getDestinations, getSiteSettings, getTourOptions } from "@/lib/api";
import { IMG } from "@/lib/data/images";

export const metadata: Metadata = {
  title: "Customized Tour – Design Your Own Holiday",
  description:
    "Tell us where, when and how you like to travel. A Hanumant Holidays expert designs your customized tour, with hotels, transport and sightseeing, and sends a free quote.",
  alternates: { canonical: "/customised-tour" },
};

const promises = [
  { title: "Your dates, your pace", body: "Leave on the day you choose and spend as long as you like in each place." },
  { title: "Hotels you pick", body: "Budget, 3-star, 4-star, luxury or a homestay: we book what suits you." },
  { title: "Private transport", body: "A sedan, SUV, Tempo Traveller or coach for your group, with an experienced driver." },
  { title: "One expert, start to finish", body: "The same person plans your trip and stays on call while you travel." },
];

export default async function CustomTourPage() {
  const [destinations, site, tours] = await Promise.all([getDestinations(), getSiteSettings(), getTourOptions()]);
  const groups = [
    { label: "Domestic tours", items: destinations.filter((d) => d.region === "india") },
    { label: "International tours", items: destinations.filter((d) => d.region === "international") },
  ];

  return (
    <>
      <PageHero
        image={IMG.himachal}
        crumbs={[{ label: "Home", href: "/" }, { label: "Customized tour" }]}
        title="Customize your"
        script="dream tour"
        subtitle="Pick the place, dates, hotels and vehicle. Our travel expert designs the itinerary around you and sends a free quote."
      >
        <ul className="mt-8 flex flex-wrap gap-6 text-sm text-white/85">
          <li className="flex items-center gap-2">
            <Clock className="size-4 text-saffron-400" /> Takes 2 minutes
          </li>
          <li className="flex items-center gap-2">
            <Headset className="size-4 text-saffron-400" /> Real human expert
          </li>
          <li className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-saffron-400" /> 100% free, no spam
          </li>
        </ul>
      </PageHero>

      {/* intro + trust numbers */}
      <section className="container-x py-16 md:py-20">
        <div className="grid gap-12 lg:grid-cols-[1.1fr_1fr] lg:items-center">
          <Reveal>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-saffron-600">Made to measure</p>
            <h2 className="font-display mt-2 text-3xl text-navy-900 md:text-[2.6rem] md:leading-tight">Customize your tour with Hanumant Holidays</h2>
            <p className="mt-4 text-lg leading-relaxed text-ink-700">
              A fixed package doesn&apos;t fit every family. Tell us where you want to go, when, who is travelling and how you like to stay, and we
              build the trip around you: the route, hotels, vehicle, sightseeing and meals. You get a clear day-by-day plan and one price, with no
              surprises.
            </p>
            <ul className="mt-6 grid gap-4 sm:grid-cols-2">
              {promises.map((p) => (
                <li key={p.title} className="rounded-2xl bg-sand-50 p-4">
                  <p className="font-semibold text-navy-900">{p.title}</p>
                  <p className="mt-1 text-sm text-ink-700">{p.body}</p>
                </li>
              ))}
            </ul>
          </Reveal>
          <Reveal delay={0.1}>
            <div className="grid grid-cols-2 gap-4">
              {site.stats.slice(0, 3).map((s) => (
                <div key={s.label} className="rounded-3xl bg-white p-6 text-center shadow-soft ring-1 ring-navy-900/5">
                  <p className="font-display text-4xl font-semibold text-navy-900">
                    <CountUp to={s.value} suffix={s.suffix} />
                  </p>
                  <p className="mt-1 text-sm font-medium text-ink-500">{s.label}</p>
                </div>
              ))}
              <div className="rounded-3xl bg-navy-900 p-6 text-center text-white shadow-soft">
                <p className="font-display text-4xl font-semibold">
                  <CountUp to={site.googleRating} decimals={1} />
                  <Star className="mb-1.5 ml-1 inline size-6 fill-gold-400 text-gold-400" />
                </p>
                <p className="mt-1 text-sm font-medium text-white/70">Google rating</p>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* the form */}
      <section className="container-x pb-20">
        {/* The form reads ?tour= from the address, so it renders inside a Suspense boundary. */}
        <Suspense fallback={<div className="h-[56rem] animate-pulse rounded-[2rem] bg-white shadow-lift ring-1 ring-navy-900/5" />}>
          <CustomTourForm tours={tours} />
        </Suspense>
      </section>

      {/* destinations by region */}
      <section className="bg-sand-50 py-16 md:py-20">
        <div className="container-x">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-saffron-600">Need ideas?</p>
              <h2 className="font-display mt-2 text-3xl text-navy-900">Where we customize tours</h2>
            </div>
            <Link href="/tours" className="inline-flex items-center gap-1.5 font-semibold text-saffron-600 hover:underline">
              View all tours <ArrowRight className="size-4" />
            </Link>
          </div>
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {groups.map((g) => (
              <div key={g.label} className="rounded-3xl bg-white p-6 shadow-soft ring-1 ring-navy-900/5 md:p-8">
                <h3 className="font-display text-xl text-navy-900">{g.label}</h3>
                <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2.5 sm:grid-cols-3">
                  {g.items.map((d) => (
                    <li key={d.slug}>
                      <Link href={`/destinations/${d.slug}`} className="group inline-flex items-center gap-1.5 text-ink-700 transition hover:text-saffron-600">
                        <span className="size-1.5 rounded-full bg-saffron-400 transition group-hover:scale-125" />
                        {d.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
