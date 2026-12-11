import { ChevronRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn, unsplash } from "@/lib/utils";

export interface Crumb {
  label: string;
  href?: string;
}

export function Breadcrumbs({ items, light }: { items: Crumb[]; light?: boolean }) {
  const ld = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.label, item: c.href })),
  };
  return (
    <nav aria-label="Breadcrumb">
      <ol className={cn("flex flex-wrap items-center gap-1.5 text-sm", light ? "text-white/70" : "text-ink-500")}>
        {items.map((c, i) => (
          <li key={c.label} className="flex items-center gap-1.5">
            {i > 0 && <ChevronRight className="size-3.5 opacity-60" />}
            {c.href ? (
              <Link href={c.href} className={cn("transition", light ? "hover:text-white" : "hover:text-navy-900")}>
                {c.label}
              </Link>
            ) : (
              <span aria-current="page" className={light ? "text-white" : "text-navy-900"}>
                {c.label}
              </span>
            )}
          </li>
        ))}
      </ol>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
    </nav>
  );
}

export function PageHero({
  title,
  script,
  subtitle,
  image,
  crumbs,
  children,
  tall,
}: {
  title: ReactNode;
  script?: string;
  subtitle?: ReactNode;
  image: string;
  crumbs: Crumb[];
  children?: ReactNode;
  tall?: boolean;
}) {
  return (
    <section className={cn("relative isolate overflow-hidden bg-navy-950", tall ? "pb-24 pt-40 md:pb-32 md:pt-52" : "pb-16 pt-36 md:pb-20 md:pt-44")}>
      <Image src={unsplash(image, 1920, 60)} alt="" fill preload fetchPriority="high" sizes="100vw" className="-z-10 animate-kenburns object-cover" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-navy-950/80 via-navy-950/55 to-navy-950/85" />
      <div className="container-x">
        <Breadcrumbs items={crumbs} light />
        <h1 className="mt-5 max-w-4xl text-[clamp(2.3rem,1.5rem+3.4vw,4.4rem)] font-semibold leading-[1.05] text-white text-balance">
          {title}
          {script && <span className="font-script ml-3 inline-block -rotate-2 text-[1.2em] font-normal text-saffron-400">{script}</span>}
        </h1>
        {subtitle && <div className="mt-5 max-w-2xl text-lg leading-relaxed text-white/80">{subtitle}</div>}
        {children}
      </div>
    </section>
  );
}
