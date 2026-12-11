"use client";

import { Heart } from "lucide-react";
import * as m from "motion/react-m";
import { useWishlist } from "./WishlistContext";
import { cn } from "@/lib/utils";

export function WishlistButton({ slug, className }: { slug: string; className?: string }) {
  const { has, toggle } = useWishlist();
  const active = has(slug);
  return (
    <m.button
      type="button"
      whileTap={{ scale: 0.8 }}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle(slug);
      }}
      aria-pressed={active}
      aria-label={active ? "Remove from wishlist" : "Save to wishlist"}
      className={cn(
        "grid size-10 place-items-center rounded-full bg-white/90 shadow-soft backdrop-blur transition hover:bg-white",
        className,
      )}
    >
      <m.span key={String(active)} initial={{ scale: active ? 0.4 : 1 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 12 }}>
        <Heart className={cn("size-[18px] transition-colors", active ? "fill-red-500 text-red-500" : "text-navy-900")} />
      </m.span>
    </m.button>
  );
}
