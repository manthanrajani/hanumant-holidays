"use client";

import * as Accordion from "@radix-ui/react-accordion";
import { BedDouble, ChevronDown, Coffee, Moon, Sun } from "lucide-react";
import { useState } from "react";
import type { ItineraryDay } from "@/lib/types";

const mealMeta = {
  B: { label: "Breakfast", Icon: Coffee },
  L: { label: "Lunch", Icon: Sun },
  D: { label: "Dinner", Icon: Moon },
};

export function Itinerary({ days }: { days: ItineraryDay[] }) {
  const all = days.map((d) => String(d.day));
  const [open, setOpen] = useState<string[]>(["1"]);
  const expanded = open.length === days.length;

  return (
    <div>
      <div className="mb-5 flex justify-end">
        <button type="button" onClick={() => setOpen(expanded ? [] : all)} className="text-sm font-semibold text-saffron-600 hover:underline">
          {expanded ? "Collapse all" : "Expand all days"}
        </button>
      </div>
      <Accordion.Root type="multiple" value={open} onValueChange={setOpen} className="relative">
        <div className="absolute bottom-6 left-[1.4rem] top-6 w-px border-l-2 border-dashed border-sand-200" aria-hidden />
        {days.map((d) => (
          <Accordion.Item key={d.day} value={String(d.day)} className="group relative pb-4 pl-16 last:pb-0">
            <span className="font-display absolute left-0 top-1 grid size-11 place-items-center rounded-full bg-white text-sm font-semibold text-navy-900 ring-2 ring-sand-200 transition group-data-[state=open]:bg-saffron-600 group-data-[state=open]:text-white group-data-[state=open]:ring-saffron-100">
              {String(d.day).padStart(2, "0")}
            </span>
            <div className="rounded-2xl bg-white shadow-soft ring-1 ring-navy-900/5 transition group-data-[state=open]:shadow-lift">
              <Accordion.Header>
                <Accordion.Trigger className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left">
                  <span>
                    <span className="block text-xs font-bold uppercase tracking-wider text-saffron-600">Day {d.day}</span>
                    <span className="mt-0.5 block font-semibold text-navy-900 md:text-lg">{d.title}</span>
                  </span>
                  <ChevronDown className="size-5 shrink-0 text-ink-500 transition-transform duration-300 group-data-[state=open]:rotate-180" />
                </Accordion.Trigger>
              </Accordion.Header>
              <Accordion.Content className="overflow-hidden data-[state=closed]:animate-[accUp_.3s_ease-out] data-[state=open]:animate-[accDown_.35s_cubic-bezier(.22,1,.36,1)]">
                <div className="border-t border-dashed border-sand-200 px-5 pb-5 pt-4">
                  <p className="leading-relaxed text-ink-700">{d.description}</p>
                  <div className="mt-4 flex flex-wrap gap-2 text-xs font-medium">
                    {d.meals.map((mm) => {
                      const { label, Icon } = mealMeta[mm];
                      return (
                        <span key={mm} className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1.5 text-teal-700">
                          <Icon className="size-3.5" /> {label}
                        </span>
                      );
                    })}
                    {d.overnight && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-navy-50 px-3 py-1.5 text-navy-700">
                        <BedDouble className="size-3.5" /> Overnight: {d.overnight}
                      </span>
                    )}
                  </div>
                </div>
              </Accordion.Content>
            </div>
          </Accordion.Item>
        ))}
      </Accordion.Root>
      <style>{`
        @keyframes accDown{from{height:0;opacity:0}to{height:var(--radix-accordion-content-height);opacity:1}}
        @keyframes accUp{from{height:var(--radix-accordion-content-height);opacity:1}to{height:0;opacity:0}}
      `}</style>
    </div>
  );
}
