"use client";

import { useScroll, useSpring, useTransform } from "motion/react";
import * as m from "motion/react-m";
import { ClipboardList, MessagesSquare, Plane, Sparkles } from "lucide-react";
import Image from "next/image";
import { useRef } from "react";
import { IMG } from "@/lib/data/images";
import { unsplash } from "@/lib/utils";

const steps = [
  { Icon: MessagesSquare, title: "Tell us your dream", body: "Share dates, budget and who's travelling, by form, call or WhatsApp.", img: IMG.tajArch },
  { Icon: ClipboardList, title: "Get a tailored plan", body: "Within hours you receive 2–3 handpicked itineraries with transparent prices.", img: IMG.keralaHouseboat },
  { Icon: Plane, title: "Travel worry-free", body: "Confirm with 25% advance. We handle hotels, transfers, food and 24×7 support.", img: IMG.ladakh },
  { Icon: Sparkles, title: "Come home with memories", body: "Share your photos, and enjoy loyalty savings on your next Hanumant journey.", img: IMG.lakeSunset },
];

/** A dotted route that draws itself as you scroll, connecting the four steps. */
export function HowItWorks() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 75%", "end 60%"] });
  const progress = useSpring(scrollYProgress, { stiffness: 80, damping: 20, mass: 0.4 });
  // Moved by `left`, not a 100% translate of a full-width box, which widened the page.
  const planeLeft = useTransform(progress, [0, 1], ["0%", "100%"]);

  return (
    <div ref={ref} className="relative">
      {/* desktop route line */}
      <div className="pointer-events-none absolute inset-x-[12.5%] top-[7.25rem] hidden lg:block" aria-hidden>
        <svg viewBox="0 0 1000 80" preserveAspectRatio="none" className="h-20 w-full overflow-visible">
          <path d="M0 40 C 160 -10, 340 90, 500 40 S 840 -10, 1000 40" fill="none" stroke="var(--color-sand-200)" strokeWidth="3" strokeDasharray="2 10" strokeLinecap="round" />
          <m.path
            d="M0 40 C 160 -10, 340 90, 500 40 S 840 -10, 1000 40"
            fill="none"
            stroke="var(--color-saffron-500)"
            strokeWidth="3"
            strokeLinecap="round"
            style={{ pathLength: progress }}
          />
        </svg>
        <m.div className="absolute -top-1" style={{ left: planeLeft }}>
          <Plane className="-ml-3 size-6 rotate-45 text-saffron-500" />
        </m.div>
      </div>

      <ol className="relative grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
        {steps.map((s, i) => (
          <m.li
            key={s.title}
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "0px 0px -15% 0px" }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1], delay: i * 0.12 }}
            className="flex flex-col items-center text-center"
          >
            <div className="relative">
              <div className="relative size-44 overflow-hidden rounded-full ring-8 ring-white shadow-lift">
                <Image src={unsplash(s.img, 400)} alt="" fill sizes="176px" className="object-cover" />
              </div>
              <span className="absolute -right-1 top-2 grid size-12 place-items-center rounded-full bg-saffron-500 text-white shadow-lg ring-4 ring-sand-50">
                <s.Icon className="size-5" />
              </span>
              <span className="font-display absolute -left-3 bottom-2 grid size-10 place-items-center rounded-full bg-navy-900 text-lg font-semibold text-white ring-4 ring-sand-50">
                {i + 1}
              </span>
            </div>
            <h3 className="font-display mt-7 text-xl font-semibold text-navy-900">{s.title}</h3>
            <p className="mt-2 max-w-64 text-[0.95rem] leading-relaxed text-ink-700">{s.body}</p>
          </m.li>
        ))}
      </ol>
    </div>
  );
}
