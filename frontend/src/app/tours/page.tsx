import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHero } from "@/components/layout/PageHero";
import { PackageCard, PackageCardSkeleton } from "@/components/package/PackageCard";
import { ActiveChips, SortSelect, TourFilters } from "@/components/tours/TourFilters";
import { EnquireButton } from "@/components/forms/EnquireButton";
import { getDestinations, getPackages, getThemes } from "@/lib/api";
import { IMG } from "@/lib/data/images";
import { filtersToQuery, parseFilters } from "@/lib/filters";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "All Tour Packages",
  description: "Browse domestic and international tour packages, group tours, yatras and honeymoon holidays. Filter by destination, budget, duration and month.",
  alternates: { canonical: "/tours" },
};

async function Results({ searchParams }: { searchParams: PageProps<"/tours">["searchParams"] }) {
  const sp = await searchParams;
  const current = parseFilters(sp);
  const [data, themes, destinations] = await Promise.all([getPackages(current), getThemes(), getDestinations()]);
  const labels: Record<string, string> = Object.fromEntries([
    ...themes.map((t) => [t.slug, t.name]),
    ...destinations.map((d) => [d.slug, d.name]),
  ]);

  return (
    <div className="grid gap-8 lg:grid-cols-[300px_1fr]">
      <TourFilters current={current} themes={themes} destinations={destinations.map((d) => ({ value: d.slug, label: d.name }))} total={data.total} />
      <div>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <p className="text-ink-700">
            <span className="font-display text-2xl font-semibold text-navy-900">{data.total}</span> {data.total === 1 ? "tour" : "tours"} found
          </p>
          <div className="flex items-center gap-2">
            <div className="lg:hidden">{/* mobile filter trigger is rendered inside TourFilters */}</div>
            <SortSelect current={current} />
          </div>
        </div>
        <h2 className="sr-only">Tour packages</h2>
        <div className="mb-6">
          <ActiveChips current={current} labels={labels} />
        </div>

        {data.items.length === 0 ? (
          <div className="rounded-3xl bg-white p-12 text-center shadow-soft">
            <p className="font-display text-2xl text-navy-900">No tours match these filters</p>
            <p className="mt-2 text-ink-700">Try removing a filter, or let our experts craft a custom plan for you.</p>
            <div className="mt-6 flex justify-center gap-3">
              <Link href="/tours" className="inline-flex h-11 items-center rounded-full border border-navy-900/15 px-6 font-semibold text-navy-900">
                Clear filters
              </Link>
              <EnquireButton label="Get a custom quote" />
            </div>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {data.items.map((p) => (
              <PackageCard key={p.slug} p={p} morph sizes="(min-width: 1280px) 30vw, (min-width: 640px) 45vw, 92vw" />
            ))}
          </div>
        )}

        {data.pages > 1 && (
          <nav aria-label="Pagination" className="mt-12 flex justify-center gap-2">
            {Array.from({ length: data.pages }, (_, i) => i + 1).map((n) => (
              <Link
                key={n}
                href={`/tours?${filtersToQuery({ ...current, page: n === 1 ? undefined : n })}`}
                scroll={false}
                aria-current={n === data.page ? "page" : undefined}
                className={cn(
                  "grid size-11 place-items-center rounded-full font-semibold transition",
                  n === data.page ? "bg-navy-900 text-white" : "bg-white text-navy-900 ring-1 ring-sand-200 hover:ring-navy-900/30",
                )}
              >
                {n}
              </Link>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
}

function ResultsSkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-[300px_1fr]">
      <div className="skeleton hidden h-[600px] rounded-3xl lg:block" />
      <div>
        <div className="skeleton mb-8 h-10 w-48 rounded-xl" />
        <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <PackageCardSkeleton key={i} />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function ToursPage(props: PageProps<"/tours">) {
  return (
    <>
      <PageHero
        image={IMG.himalaya}
        crumbs={[{ label: "Home", href: "/" }, { label: "Tours" }]}
        title="Find your perfect"
        script="holiday"
        subtitle="Domestic, international, group tours and yatras. Transparent prices, handpicked stays and pure veg food options on every trip."
      />
      <section className="container-x py-12 md:py-16">
        <Suspense fallback={<ResultsSkeleton />}>
          <Results searchParams={props.searchParams} />
        </Suspense>
      </section>
    </>
  );
}
