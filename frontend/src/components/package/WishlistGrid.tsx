"use client";

import { Heart } from "lucide-react";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { WhatsAppIcon } from "@/components/ui/icons";
import type { PackageCard as Card } from "@/lib/types";
import { whatsappLink } from "@/lib/utils";
import { PackageCard } from "./PackageCard";
import { useWishlist } from "./WishlistContext";
import { useSite } from "@/components/layout/SiteContext";

export function WishlistGrid({ cards }: { cards: Card[] }) {
  const site = useSite();
  const { items } = useWishlist();
  const saved = cards.filter((c) => items.includes(c.slug));

  if (!saved.length) {
    return (
      <div className="mx-auto max-w-lg rounded-3xl bg-white p-12 text-center shadow-soft">
        <span className="mx-auto grid size-16 place-items-center rounded-full bg-saffron-50 text-saffron-500">
          <Heart className="size-7" />
        </span>
        <p className="font-display mt-5 text-2xl text-navy-900">No saved holidays yet</p>
        <p className="mt-2 text-ink-700">Tap the ♥ on any package and it will appear here.</p>
        <Link href="/tours" className={buttonClass("primary", "md", "mt-6")}>
          Explore tours
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <p className="text-ink-700">
          <b className="font-display text-2xl text-navy-900">{saved.length}</b> saved {saved.length === 1 ? "holiday" : "holidays"}
        </p>
        <a
          href={whatsappLink(`Hi Hanumant Holidays, I'm interested in these packages:\n${saved.map((s) => `• ${s.title}`).join("\n")}`, site.whatsapp)}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClass("whatsapp", "md")}
        >
          <WhatsAppIcon className="size-4" /> Enquire about all
        </a>
      </div>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {saved.map((p) => (
          <PackageCard key={p.slug} p={p} />
        ))}
      </div>
    </>
  );
}
