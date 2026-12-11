"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export function SectionTabs({ sections }: { sections: { id: string; label: string }[] }) {
  const [active, setActive] = useState(sections[0]?.id);

  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-140px 0px -60% 0px" },
    );
    sections.forEach((s) => {
      const el = document.getElementById(s.id);
      if (el) obs.observe(el);
    });
    return () => obs.disconnect();
  }, [sections]);

  return (
    <nav aria-label="Package sections" className="sticky top-[76px] z-20 -mx-5 border-b border-sand-200 bg-sand-50/90 px-5 backdrop-blur-xl md:mx-0 md:rounded-2xl md:border md:bg-white/90 md:px-2">
      <ul className="no-scrollbar flex gap-1 overflow-x-auto py-2">
        {sections.map((s) => (
          <li key={s.id}>
            <a
              href={`#${s.id}`}
              className={cn(
                "block whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition",
                active === s.id ? "bg-navy-900 text-white" : "text-ink-700 hover:bg-sand-100",
              )}
            >
              {s.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
