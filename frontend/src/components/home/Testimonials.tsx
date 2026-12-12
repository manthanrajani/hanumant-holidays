import { Quote } from "lucide-react";
import Image from "next/image";
import { Stars } from "@/components/ui/Stars";
import type { Testimonial } from "@/lib/types";
import { unsplash } from "@/lib/utils";

function Card({ t }: { t: Testimonial }) {
  return (
    <figure className="relative flex h-full w-[300px] shrink-0 flex-col rounded-3xl bg-white p-6 shadow-soft ring-1 ring-navy-900/5 sm:w-[340px] sm:p-7 md:w-[400px]">
      <Quote className="absolute right-6 top-6 size-10 text-saffron-100" aria-hidden />
      <Stars value={t.rating} />
      <blockquote className="mt-4 text-[1.02rem] leading-relaxed text-ink-900">&ldquo;{t.quote}&rdquo;</blockquote>
      <figcaption className="mt-auto flex items-center gap-3 pt-6">
        <span className="relative size-12 shrink-0 overflow-hidden rounded-full ring-2 ring-saffron-100">
          <Image src={unsplash(t.photo, 120, 60)} alt="" fill sizes="48px" className="object-cover" />
        </span>
        <span className="min-w-0">
          <span className="block font-semibold text-navy-900">{t.name}</span>
          <span className="block text-xs leading-relaxed text-ink-500">
            {t.city} · {t.tour} · {t.month}
          </span>
        </span>
      </figcaption>
    </figure>
  );
}

/**
 * Infinite CSS marquee: pauses on hover/focus; static under reduced motion.
 * Each row holds its cards twice and slides by half its width, so the loop is seamless.
 * The rows clip sideways only (vertical padding keeps the card shadows), and the edge fades
 * are plain gradient overlays rather than a mask on the moving layer, which Chrome can tile into seams.
 */
export function Testimonials({ items }: { items: Testimonial[] }) {
  const half = Math.ceil(items.length / 2);
  const rows = [items.slice(0, half), items.slice(half)].filter((r) => r.length);
  return (
    <div className="relative">
      <div className="space-y-2">
        {rows.map((row, r) => {
          // Repeat short rows so one copy is wider than any screen (cards are 300–400px + 24px gap).
          const copies = Math.max(1, Math.ceil(2800 / (row.length * 324)));
          const set = Array.from({ length: copies }, () => row).flat();
          return (
          <div key={r} className="group flex overflow-x-clip py-4">
            <div
              className="flex w-max animate-marquee items-stretch gap-6 pr-6 [backface-visibility:hidden] [will-change:transform] group-hover:[animation-play-state:paused] group-focus-within:[animation-play-state:paused]"
              style={{ animationDirection: r ? "reverse" : "normal", animationDuration: `${(70 + r * 12) * copies}s` }}
            >
              {[...set, ...set].map((t, i) => (
                <div key={i} className="flex" aria-hidden={i >= row.length ? true : undefined}>
                  <Card t={t} />
                </div>
              ))}
            </div>
          </div>
          );
        })}
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-white to-transparent sm:w-24" />
      <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-white to-transparent sm:w-24" />
    </div>
  );
}
