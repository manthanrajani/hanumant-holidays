import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { CtaBand } from "@/components/home/CtaBand";
import { PageHero } from "@/components/layout/PageHero";
import { Stagger, StaggerItem } from "@/components/motion/Reveal";
import { PackageCard } from "@/components/package/PackageCard";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { getPackages } from "@/lib/api";
import type { PackageFilters } from "@/lib/types";

export async function ThemeLanding({
  filters,
  image,
  crumb,
  title,
  script,
  subtitle,
  perks,
  listTitle,
  children,
}: {
  filters: PackageFilters;
  image: string;
  crumb: string;
  title: string;
  script: string;
  subtitle: string;
  perks: string[];
  listTitle: string;
  children?: ReactNode;
}) {
  const { items } = await getPackages(filters);
  return (
    <>
      <PageHero image={image} crumbs={[{ label: "Home", href: "/" }, { label: crumb }]} title={title} script={script} subtitle={subtitle}>
        <ul className="mt-8 flex flex-wrap gap-2">
          {perks.map((p) => (
            <li key={p} className="flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-sm font-medium text-white ring-1 ring-white/20 backdrop-blur">
              <Check className="size-4 text-saffron-400" /> {p}
            </li>
          ))}
        </ul>
      </PageHero>

      {children}

      <section className="section">
        <div className="container-x">
          <SectionHeading eyebrow={`${items.length} packages`} title={listTitle} />
          <Stagger className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((p) => (
              <StaggerItem key={p.slug}>
                <PackageCard p={p} morph />
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </section>
      <CtaBand />
    </>
  );
}
