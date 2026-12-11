import { Quote } from "lucide-react";
import Image from "next/image";
import { Stars } from "@/components/ui/Stars";
import type { Testimonial } from "@/lib/types";
import { unsplash } from "@/lib/utils";

function Card({ t }: { t: Testimonial }) {
  return (
    <figure className="relative w-[340px] shrink-0 rounded-3xl bg-white p-7 shadow-soft ring-1 ring-navy-900/5 md:w-[400px]">
      <Quote className="absolute right-6 top-6 size-10 text-saffron-100" aria-hidden />
      <Stars value={t.rating} />
      <blockquote className="mt-4 text-[1.02rem] leading-relaxed text-ink-900">&ldquo;{t.quote}&rdquo;</blockquote>
      <figcaption className="mt-6 flex items-center gap-3">
        <span className="relative size-12 overflow-hidden rounded-full ring-2 ring-saffron-100">
          <Image src={unsplash(t.photo, 120, 60)} alt="" fill sizes="48px" className="object-cover" />
        </span>
        <span>
          <span className="block font-semibold text-navy-900">{t.name}</span>
          <span className="block text-xs text-ink-500">
            {t.city} · {t.tour} · {t.month}
          </span>
        </span>
      </figcaption>
    </figure>
  );
}

/** Infinite CSS marquee: pauses on hover/focus; static under reduced motion. */
export function Testimonials({ items }: { items: Testimonial[] }) {
  const half = Math.ceil(items.length / 2);
  const rows = [items.slice(0, half), items.slice(half)];
  return (
    <div className="space-y-6 [mask-image:linear-gradient(90deg,transparent,black_8%,black_92%,transparent)]">
      {rows.map((row, r) => (
        <div key={r} className="group flex overflow-hidden">
          <div
            className="flex w-max animate-marquee gap-6 pr-6 group-hover:[animation-play-state:paused] group-focus-within:[animation-play-state:paused]"
            style={{ animationDirection: r ? "reverse" : "normal", animationDuration: `${70 + r * 12}s` }}
          >
            {[...row, ...row, ...row].map((t, i) => (
              <div key={i} aria-hidden={i >= row.length ? true : undefined}>
                <Card t={t} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
