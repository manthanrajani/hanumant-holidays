import type { Metadata } from "next";
import Image from "next/image";
import { CtaBand } from "@/components/home/CtaBand";
import { StatsStrip } from "@/components/home/StatsStrip";
import { PageHero } from "@/components/layout/PageHero";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/Reveal";
import { iconMap } from "@/components/ui/icons";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { whyUs } from "@/lib/data/content";
import { IMG } from "@/lib/data/images";
import { unsplash } from "@/lib/utils";
import { getSiteSettings } from "@/lib/api";

export const metadata: Metadata = {
  title: "About Us – Our Story",
  description: "Hanumant Holidays: journeys made with devotion. Learn about our story, values and the team behind your holidays.",
  alternates: { canonical: "/about" },
};

const timeline = [
  { year: "2014", text: "Started in Surat with weekend yatras to Saputara and Somnath for 40 travellers." },
  { year: "2017", text: "Launched our first Kashmir and Char Dham group tours with our own Maharaj kitchen." },
  { year: "2020", text: "Went digital: WhatsApp-first planning and contactless documents during the pandemic." },
  { year: "2023", text: "Expanded to international holidays: Dubai, Thailand, Bali, Singapore and Vietnam group departures." },
  { year: "2026", text: "25,000+ happy travellers, branches in Ahmedabad and Mumbai, and still counting." },
];

export default async function AboutPage() {
  const site = await getSiteSettings();
  return (
    <>
      <PageHero
        tall
        image={IMG.himalaya}
        crumbs={[{ label: "Home", href: "/" }, { label: "About us" }]}
        title="Journeys made with"
        script="devotion"
        subtitle="Like Hanuman ji's unwavering seva, we believe a journey is built on care, strength and trust. That belief has guided every trip we've planned since day one."
      />

      <StatsStrip />

      <section className="section">
        <div className="container-x grid items-center gap-12 lg:grid-cols-2">
          <Reveal className="relative">
            <div className="relative aspect-[4/5] overflow-hidden rounded-[2rem]">
              <Image src={unsplash(IMG.kedarnath, 1000)} alt="Kedarnath temple in the Himalaya" fill sizes="(min-width:1024px) 45vw, 100vw" className="object-cover" />
            </div>
            <div className="absolute -bottom-8 -right-4 w-48 rounded-3xl bg-white p-4 shadow-lift md:-right-8 md:w-56">
              <Image src="/brand/logo-640.webp" alt="Hanumant Holidays logo" width={224} height={224} className="h-auto w-full" />
            </div>
          </Reveal>
          <div>
            <SectionHeading eyebrow="Our story" title="Small beginnings, big" script="heart" />
            <Reveal className="-mt-4 space-y-4 text-lg leading-relaxed text-ink-700">
              <p>
                Hanumant Holidays began with a simple idea: travel should feel as safe and caring as a trip with family. What started as small pilgrimages from Surat has grown into a full-service travel company planning holidays
                across India and the world.
              </p>
              <p>
                We still do things the old-fashioned way where it matters: personally inspected hotels, pure vegetarian and Jain kitchens on our group tours, and a real person on the phone at 2 AM if you need one. And we do
                things the modern way everywhere else, with instant quotes, WhatsApp updates and secure online payments.
              </p>
            </Reveal>
          </div>
        </div>
      </section>

      <section className="section bg-white">
        <div className="container-x">
          <SectionHeading eyebrow="Milestones" title="Our journey so far" align="center" />
          <ol className="relative mx-auto max-w-3xl border-l-2 border-dashed border-sand-200 pl-8">
            {timeline.map((t, i) => (
              <Reveal as="li" key={t.year} delay={i * 0.05} className="relative pb-10 last:pb-0">
                <span className="absolute -left-[2.6rem] top-0 grid size-8 place-items-center rounded-full bg-saffron-500 ring-4 ring-white" />
                <p className="font-display text-2xl font-semibold text-saffron-600">{t.year}</p>
                <p className="mt-1 text-lg text-ink-700">{t.text}</p>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      <section className="section">
        <div className="container-x">
          <SectionHeading eyebrow="What we stand for" title="Our promise to you" align="center" />
          <Stagger className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {whyUs.map((w) => {
              const Icon = iconMap[w.icon];
              return (
                <StaggerItem key={w.title}>
                  <div className="h-full rounded-3xl bg-white p-7 shadow-soft ring-1 ring-navy-900/5">
                    <Icon className="size-7 text-saffron-500" />
                    <h3 className="font-display mt-4 text-xl font-semibold text-navy-900">{w.title}</h3>
                    <p className="mt-2 text-ink-700">{w.body}</p>
                  </div>
                </StaggerItem>
              );
            })}
          </Stagger>
          <Reveal className="mt-12 flex flex-wrap items-center justify-center gap-x-10 gap-y-4">
            {site.accreditations.map((a) => (
              <span key={a} className="font-display text-xl font-semibold text-navy-900/60">
                {a}
              </span>
            ))}
          </Reveal>
        </div>
      </section>

      <CtaBand />
    </>
  );
}
