import type { ReactNode } from "react";
import { IMG } from "@/lib/data/images";
import { PageHero } from "./PageHero";

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <PageHero image={IMG.lakeSunset} crumbs={[{ label: "Home", href: "/" }, { label: title }]} title={title} subtitle="Last updated: December 2026" />
      <section className="container-x py-14 md:py-20">
        <div className="mx-auto max-w-3xl space-y-5 rounded-[2rem] bg-white p-8 text-[1.02rem] leading-relaxed text-ink-700 shadow-soft md:p-12 [&_h2]:font-display [&_h2]:mt-8 [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:text-navy-900 [&_li]:ml-5 [&_li]:list-disc">
          {children}
          <p className="rounded-xl bg-saffron-50 p-4 text-sm text-navy-900">
            This is placeholder text. Please have the final version reviewed by your legal advisor before going live.
          </p>
        </div>
      </section>
    </>
  );
}
