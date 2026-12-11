import type { Metadata } from "next";
import { PageHero } from "@/components/layout/PageHero";
import { WishlistGrid } from "@/components/package/WishlistGrid";
import { getPackages } from "@/lib/api";
import { IMG } from "@/lib/data/images";

export const metadata: Metadata = {
  title: "My Wishlist",
  robots: { index: false },
};

export default async function WishlistPage() {
  // Small catalogue: ship all cards, filter client-side by saved slugs.
  const all = await getPackages({ page: 1 });
  const more = all.pages > 1 ? await Promise.all(Array.from({ length: all.pages - 1 }, (_, i) => getPackages({ page: i + 2 }))) : [];
  const cards = [...all.items, ...more.flatMap((p) => p.items)];
  return (
    <>
      <PageHero image={IMG.resortPool} crumbs={[{ label: "Home", href: "/" }, { label: "Wishlist" }]} title="Your saved" script="holidays" subtitle="Tap the heart on any package to save it here, then share it with family or enquire in one click." />
      <section className="container-x py-14 md:py-20">
        <WishlistGrid cards={cards} />
      </section>
    </>
  );
}
