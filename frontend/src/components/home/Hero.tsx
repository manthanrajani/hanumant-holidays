"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { ChevronDown, Star } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Magnetic } from "@/components/motion/Magnetic";
import { buttonClass } from "@/components/ui/button";
import { IMG } from "@/lib/data/images";
import { unsplash } from "@/lib/utils";
import { useSite } from "@/components/layout/SiteContext";

const slides = [
  { id: IMG.kashmir, place: "Dal Lake, Kashmir" },
  { id: IMG.kedarnath, place: "Kedarnath, Uttarakhand" },
  { id: IMG.ladakh, place: "Leh – Ladakh" },
  { id: IMG.bali, place: "Bali, Indonesia" },
  { id: IMG.kerala, place: "Alleppey, Kerala" },
];

function Words({ text, delay = 0, className }: { text: string; delay?: number; className?: string }) {
  return (
    <span className={className}>
      {text.split(" ").map((w, i) => (
        <span key={i} className="inline-block overflow-hidden pb-[0.12em] align-bottom">
          <span className="hero-word inline-block" style={{ animationDelay: `${delay + i * 0.07}s` }}>
            {w}&nbsp;
          </span>
        </span>
      ))}
    </span>
  );
}

export function Hero({ children }: { children: ReactNode }) {
  const site = useSite();
  const [i, setI] = useState(0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReady(true);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((x) => (x + 1) % slides.length), 6500);
    return () => clearInterval(t);
  }, []);

  return (
    <section className="relative isolate">
      <div className="relative isolate flex min-h-[100svh] flex-col overflow-hidden bg-navy-950 pb-48 pt-36 md:min-h-[860px] md:pb-56 md:pt-44">
        {/* slideshow */}
        <div className="absolute inset-0 -z-10">
          {/* First slide is server-rendered for a fast LCP */}
          <Image
            src={unsplash(slides[0].id, 1920, 60)}
            alt=""
            fill
            preload fetchPriority="high"
            sizes="100vw"
            className="animate-kenburns object-cover"
          />
          <AnimatePresence initial={false}>
            {ready && i > 0 && (
              <m.div
                key={i}
                className="absolute inset-0"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 1.4, ease: "easeInOut" }}
              >
                <Image src={unsplash(slides[i].id, 1920, 60)} alt="" fill sizes="100vw" className="animate-kenburns object-cover" />
              </m.div>
            )}
          </AnimatePresence>
          <div className="absolute inset-0 bg-gradient-to-b from-navy-950/70 via-navy-950/30 to-navy-950/80" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_20%_60%,rgb(6_26_43/0.65),transparent_60%)]" />
        </div>

        <div className="container-x relative">
          <p
            className="hero-in inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm font-medium text-white ring-1 ring-white/20 backdrop-blur-md"
          >
            <span className="flex items-center gap-0.5">
              {Array.from({ length: 5 }, (_, k) => (
                <Star key={k} className="size-3.5 fill-gold-400 text-gold-400" />
              ))}
            </span>
            Rated {site.googleRating} by {site.googleReviews.toLocaleString("en-IN")}+ travellers
          </p>

          <h1 className="mt-6 max-w-4xl text-[clamp(2.6rem,1.6rem+4.6vw,5.4rem)] font-semibold leading-[1.02] text-white">
            <Words text="Journeys made" />
            <br />
            <Words text="with" delay={0.2} />
            <span className="hero-script font-script inline-block -rotate-3 px-2 text-[1.3em] font-normal leading-none text-saffron-400">devotion</span>
          </h1>

          <p
            className="hero-rise mt-6 max-w-xl text-lg leading-relaxed text-white/85 md:text-xl"
          >
            Handcrafted holidays across India and the world. Pure veg &amp; Jain food, caring tour managers and absolutely no hidden costs.
          </p>

          <div className="hero-in mt-9 flex flex-wrap gap-3" style={{ animationDelay: "0.5s" }}>
            <Magnetic>
              <Link href="/tours?region=india" className={buttonClass("primary", "lg")}>
                Explore Domestic
              </Link>
            </Magnetic>
            <Magnetic>
              <Link href="/tours?region=international" className={buttonClass("white", "lg", "bg-white/10 text-white ring-1 ring-white/30 backdrop-blur-md hover:bg-white hover:text-navy-900")}>
                Explore International
              </Link>
            </Magnetic>
          </div>
        </div>

        {/* slide indicator */}
        <div className="container-x absolute inset-x-0 bottom-36 hidden items-center justify-between md:bottom-44 md:flex">
          <AnimatePresence mode="wait">
            <m.p
              key={i}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              className="text-sm font-medium tracking-wide text-white/75"
            >
              📍 {slides[i].place}
            </m.p>
          </AnimatePresence>
          <div className="flex gap-2">
            {slides.map((s, k) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setI(k)}
                aria-label={`Show ${s.place}`}
                className="relative h-1 w-10 overflow-hidden rounded-full bg-white/25"
              >
                {k === i && (
                  <m.span
                    className="absolute inset-y-0 left-0 bg-saffron-400"
                    initial={{ width: "0%" }}
                    animate={{ width: "100%" }}
                    transition={{ duration: 6.5, ease: "linear" }}
                  />
                )}
              </button>
            ))}
          </div>
        </div>

        <m.div
          aria-hidden
          className="absolute bottom-6 left-1/2 hidden -translate-x-1/2 text-white/60 lg:block"
          animate={{ y: [0, 6, 0] }}
          transition={{ duration: 2, repeat: Infinity }}
        >
          <ChevronDown className="size-6" />
        </m.div>
      </div>

      {/* search card overlaps the hero */}
      <div className="container-x relative z-10 -mt-32 md:-mt-36">{children}</div>
    </section>
  );
}
