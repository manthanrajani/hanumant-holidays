import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DestinationTile } from "@/components/home/DestinationTile";
import { PageHero } from "@/components/layout/PageHero";
import { Stagger, StaggerItem } from "@/components/motion/Reveal";
import { getDestinations } from "@/lib/api";
import { IMG } from "@/lib/data/images";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Destinations – Domestic & International",
  description: "Explore Kerala, Goa, Char Dham, Ladakh, Kashmir, Himachal, Nepal, Tirupati, Dubai, Bali, Thailand, Singapore, Vietnam and Bhutan with Hanumant Holidays.",
  alternates: { canonical: "/destinations" },
};

async function Grid({ searchParams }: { searchParams: PageProps<"/destinations">["searchParams"] }) {
  const sp = await searchParams;
  const region = sp.region === "india" || sp.region === "international" ? sp.region : undefined;
  const all = await getDestinations();
  const groups = (region ? [region] : (["india", "international"] as const)).map((r) => ({
    region: r,
    items: all.filter((d) => d.region === r),
  }));

  return (
    <>
      <div role="tablist" aria-label="Region" className="mb-10 flex gap-2">
        {[
          { v: undefined, l: "All" },
          { v: "india", l: "Domestic" },
          { v: "international", l: "International" },
        ].map((t) => (
          <Link
            key={t.l}
            role="tab"
            aria-selected={region === t.v}
            href={t.v ? `/destinations?region=${t.v}` : "/destinations"}
            scroll={false}
            className={cn("rounded-full px-5 py-2.5 text-sm font-semibold transition", region === t.v ? "bg-navy-900 text-white" : "bg-white text-ink-700 ring-1 ring-sand-200 hover:ring-navy-900/30")}
          >
            {t.l}
          </Link>
        ))}
      </div>
      {groups.map((g) => (
        <div key={g.region} className="mb-16 last:mb-0">
          <h2 className="h-section mb-8">{g.region === "india" ? "Domestic" : "International"}</h2>
          <Stagger className="grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-5 lg:grid-cols-4">
            {g.items.map((d) => (
              <StaggerItem key={d.slug}>
                <DestinationTile slug={d.slug} name={d.name} area={d.area} image={d.image} count={d.package_count} fromPrice={d.from_price} className="aspect-[4/5]" />
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      ))}
    </>
  );
}

export default function DestinationsPage(props: PageProps<"/destinations">) {
  return (
    <>
      <PageHero
        image={IMG.alpineLake}
        crumbs={[{ label: "Home", href: "/" }, { label: "Destinations" }]}
        title="Where will you go"
        script="next?"
        subtitle="Handpicked destinations at home and abroad, each with trusted hotels, local experts and food you'll love."
      />
      <section className="container-x py-14 md:py-20">
        <Suspense fallback={<div className="grid grid-cols-2 gap-5 md:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <div key={i} className="skeleton aspect-[4/5] rounded-3xl" />)}</div>}>
          <Grid searchParams={props.searchParams} />
        </Suspense>
      </section>
    </>
  );
}
