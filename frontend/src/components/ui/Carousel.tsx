"use client";

import useEmblaCarousel from "embla-carousel-react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Children, useCallback, useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Carousel({
  children,
  slideClass = "basis-[85%] sm:basis-1/2 lg:basis-1/3 xl:basis-1/4",
  label,
  controlsClass,
}: {
  children: ReactNode;
  slideClass?: string;
  label: string;
  controlsClass?: string;
}) {
  const [ref, api] = useEmblaCarousel({ align: "start", containScroll: "trimSnaps", dragFree: false });
  const [can, setCan] = useState({ prev: false, next: true });
  const [progress, setProgress] = useState(0);

  const update = useCallback(() => {
    if (!api) return;
    setCan({ prev: api.canScrollPrev(), next: api.canScrollNext() });
    setProgress(Math.max(0, Math.min(1, api.scrollProgress())));
  }, [api]);

  useEffect(() => {
    if (!api) return;
    const first = requestAnimationFrame(update);
    api.on("select", update).on("reInit", update).on("scroll", update);
    return () => {
      cancelAnimationFrame(first);
      api.off("select", update).off("reInit", update).off("scroll", update);
    };
  }, [api, update]);

  return (
    <div role="region" aria-roledescription="carousel" aria-label={label}>
      <div ref={ref} className="-mx-3 overflow-hidden px-3 py-4">
        <div className="-ml-5 flex touch-pan-y">
          {Children.map(children, (child, i) => (
            <div className={cn("min-w-0 shrink-0 grow-0 pl-5", slideClass)} role="group" aria-roledescription="slide" aria-label={`${i + 1}`}>
              {child}
            </div>
          ))}
        </div>
      </div>
      <div className={cn("mt-6 flex items-center gap-6", controlsClass)}>
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-sand-200">
          <div className="h-full rounded-full bg-saffron-500 transition-[width] duration-200" style={{ width: `${15 + progress * 85}%` }} />
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => api?.scrollPrev()}
            disabled={!can.prev}
            aria-label="Previous"
            className="grid size-12 place-items-center rounded-full border border-navy-900/15 bg-white text-navy-900 transition hover:bg-navy-900 hover:text-white disabled:opacity-30 disabled:hover:bg-white disabled:hover:text-navy-900"
          >
            <ArrowLeft className="size-5" />
          </button>
          <button
            type="button"
            onClick={() => api?.scrollNext()}
            disabled={!can.next}
            aria-label="Next"
            className="grid size-12 place-items-center rounded-full border border-navy-900/15 bg-white text-navy-900 transition hover:bg-navy-900 hover:text-white disabled:opacity-30 disabled:hover:bg-white disabled:hover:text-navy-900"
          >
            <ArrowRight className="size-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
