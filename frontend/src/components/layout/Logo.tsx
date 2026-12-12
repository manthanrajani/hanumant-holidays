"use client";

import Image from "next/image";
import Link from "next/link";
import { useSite } from "@/components/layout/SiteContext";
import { cn } from "@/lib/utils";

/** Brand lockup, matching the logo artwork: serif "HANUMANT", brush-script "Holidays" and the tagline. */
export function Logo({ light, className }: { light?: boolean; className?: string }) {
  const site = useSite();
  return (
    <Link href="/" aria-label={`${site.name}: home`} className={cn("group flex shrink-0 items-center gap-2.5", className)}>
      <span className="relative size-12 shrink-0 overflow-hidden rounded-full bg-white shadow-soft ring-1 ring-black/5 transition-transform duration-500 group-hover:rotate-[-8deg] md:size-14">
        <Image src="/brand/logo-160.webp" alt="" fill sizes="56px" unoptimized className="scale-[1.12] object-cover" />
      </span>
      <span className="flex flex-col items-start leading-none">
        <span
          className={cn(
            "font-display text-[1.15rem] font-semibold uppercase tracking-[0.08em] transition-colors md:text-[1.3rem]",
            light ? "text-white" : "text-navy-900",
          )}
        >
          Hanumant
        </span>
        <span className="font-brand -mt-0.5 ml-3 text-[1.2rem] leading-[1.15] text-saffron-500 md:text-[1.35rem]">Holidays</span>
        {site.tagline && (
          <span
            className={cn(
              "mt-1.5 hidden text-[0.56rem] font-semibold uppercase tracking-[0.2em] transition-colors sm:block",
              light ? "text-white/75" : "text-navy-700",
            )}
          >
            {site.tagline}
          </span>
        )}
      </span>
    </Link>
  );
}
