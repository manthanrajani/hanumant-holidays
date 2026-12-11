import { CalendarRange, Check, Clock, Plane } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EnquireButton } from "@/components/forms/EnquireButton";
import { PageHero } from "@/components/layout/PageHero";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/Reveal";
import { PackageCard } from "@/components/package/PackageCard";
import { getDestination, getDestinations } from "@/lib/api";

export async function generateStaticParams() {
  const all = await getDestinations();
  return all.map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({ params }: PageProps<"/destinations/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const d = await getDestination(slug);
  if (!d) notFound();
  return {
    title: `${d.name} Tour Packages – ${d.tagline}`,
    description: d.description,
    alternates: { canonical: `/destinations/${d.slug}` },
  };
}

async function Content({ params }: { params: PageProps<"/destinations/[slug]">["params"] }) {
  const { slug } = await params;
  const d = await getDestination(slug);
  if (!d) notFound();

  return (
    <>
      <PageHero
        tall
        image={d.image}
        crumbs={[
          { label: "Home", href: "/" },
          { label: "Destinations", href: "/destinations" },
          { label: d.name },
        ]}
        title={d.name}
        subtitle={
          <>
            <span className="font-script text-3xl text-saffron-400">{d.tagline}</span>
            <span className="mt-3 block">{d.description}</span>
          </>
        }
      >
        <div className="mt-8 flex flex-wrap gap-3">
          <EnquireButton label={`Plan my ${d.name} trip`} prefill={{ destination: d.name }} size="lg" />
        </div>
      </PageHero>

      <section className="container-x relative z-10 -mt-12">
        <Stagger className="grid gap-4 rounded-3xl bg-white p-6 shadow-lift ring-1 ring-navy-900/5 md:grid-cols-3 md:p-8">
          {[
            { Icon: CalendarRange, k: "Best time to visit", v: d.best_time },
            { Icon: Clock, k: "Ideal duration", v: d.ideal_duration },
            { Icon: Plane, k: "Nearest airport", v: d.nearest_airport },
          ].map(({ Icon, k, v }) => (
            <StaggerItem key={k} className="flex items-start gap-4">
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-saffron-50 text-saffron-600">
                <Icon className="size-5" />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-ink-500">{k}</p>
                <p className="mt-1 font-semibold text-navy-900">{v}</p>
              </div>
            </StaggerItem>
          ))}
        </Stagger>
      </section>

      <section className="container-x py-16">
        <Reveal>
          <p className="eyebrow">Don&apos;t miss</p>
          <h2 className="h-section mt-3">Top experiences in {d.name}</h2>
        </Reveal>
        <Stagger className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {d.highlights.map((h) => (
            <StaggerItem key={h} className="flex items-center gap-3 rounded-2xl bg-white p-5 shadow-soft ring-1 ring-navy-900/5">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-teal-50 text-teal-700">
                <Check className="size-4" />
              </span>
              <span className="font-semibold text-navy-900">{h}</span>
            </StaggerItem>
          ))}
        </Stagger>
      </section>

      <section className="section bg-white">
        <div className="container-x">
          <Reveal>
            <p className="eyebrow">{d.packages.length} handpicked packages</p>
            <h2 className="h-section mt-3 mb-10">{d.name} tour packages</h2>
          </Reveal>
          {d.packages.length ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {d.packages.map((p) => (
                <PackageCard key={p.slug} p={p} morph />
              ))}
            </div>
          ) : (
            <div className="rounded-3xl bg-sand-50 p-10 text-center">
              <p className="font-display text-2xl text-navy-900">We craft {d.name} holidays on request</p>
              <p className="mt-2 text-ink-700">Tell us your dates and budget and we&apos;ll design it for you.</p>
              <EnquireButton className="mt-6" label="Get a custom quote" prefill={{ destination: d.name }} />
            </div>
          )}
        </div>
      </section>
    </>
  );
}

export default function DestinationPage(props: PageProps<"/destinations/[slug]">) {
  return (
    <Suspense fallback={<div className="h-[70vh] bg-navy-950" />}>
      <Content params={props.params} />
    </Suspense>
  );
}
