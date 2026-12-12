"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { ArrowRight, Users } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { cn, formatDate, formatINR, unsplash } from "@/lib/utils";

export interface GroupDep {
  id: string;
  start_date: string;
  end_date: string;
  package_slug: string;
  package_title: string;
  image: string;
  price_twin: number;
  seats_left: number;
  total_seats: number;
  status: "open" | "filling_fast" | "sold_out";
  duration_days: number;
  duration_nights: number;
}

const monthLabel = new Intl.DateTimeFormat("en-IN", { month: "short", year: "2-digit", timeZone: "Asia/Kolkata" });

export function GroupDepartures({ departures, limit = 6 }: { departures: GroupDep[]; limit?: number }) {
  const months = useMemo(() => Array.from(new Set(departures.map((d) => d.start_date.slice(0, 7)))).slice(0, 8), [departures]);
  const [month, setMonth] = useState(months[0]);
  const list = departures.filter((d) => d.start_date.startsWith(month)).slice(0, limit);

  return (
    <div>
      <div role="tablist" aria-label="Departure month" className="no-scrollbar -mx-1 mb-8 flex gap-2 overflow-x-auto px-1 pb-1">
        {months.map((mo) => (
          <button
            key={mo}
            role="tab"
            type="button"
            aria-selected={mo === month}
            onClick={() => setMonth(mo)}
            className={cn(
              "shrink-0 rounded-2xl px-5 py-3 text-sm font-semibold transition",
              mo === month ? "bg-navy-900 text-white shadow-soft" : "bg-white text-ink-700 ring-1 ring-sand-200 hover:ring-navy-900/30",
            )}
          >
            {monthLabel.format(new Date(mo + "-01T00:00:00+05:30"))}
          </button>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <AnimatePresence mode="popLayout" initial={false}>
          {list.map((d, i) => {
            const pct = ((d.total_seats - d.seats_left) / d.total_seats) * 100;
            return (
              <m.div
                key={d.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0, transition: { delay: i * 0.05 } }}
                exit={{ opacity: 0, y: -10 }}
                className="min-w-0"
              >
                <Link
                  href={`/tours/${d.package_slug}#dates`}
                  className="group flex items-center gap-4 rounded-2xl bg-white p-3 pr-5 shadow-soft ring-1 ring-navy-900/5 transition hover:-translate-y-0.5 hover:shadow-lift"
                >
                  <div className="relative size-24 shrink-0 overflow-hidden rounded-xl">
                    <Image src={unsplash(d.image, 240, 60)} alt="" fill sizes="96px" className="object-cover transition-transform duration-700 group-hover:scale-110" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-saffron-600">
                      {formatDate(d.start_date, true)} – {formatDate(d.end_date)} · {d.duration_days}D/{d.duration_nights}N
                    </p>
                    <p className="mt-0.5 line-clamp-2 font-semibold leading-snug text-navy-900 sm:truncate">{d.package_title}</p>
                    <div className="mt-2 flex items-center gap-3">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-sand-100">
                        <div className={cn("h-full rounded-full", d.status === "sold_out" ? "bg-ink-500" : pct > 75 ? "bg-red-500" : "bg-teal-600")} style={{ width: `${pct}%` }} />
                      </div>
                      <span className={cn("flex shrink-0 items-center gap-1 text-xs font-semibold", d.status === "sold_out" ? "text-ink-500" : d.seats_left <= 6 ? "text-red-600" : "text-teal-700")}>
                        <Users className="size-3.5" />
                        {d.status === "sold_out" ? "Sold out" : `${d.seats_left} seats left`}
                      </span>
                    </div>
                  </div>
                  <div className="hidden text-right sm:block">
                    <p className="text-lg font-bold text-navy-900">{formatINR(d.price_twin)}</p>
                    <p className="text-[11px] text-ink-500">per person</p>
                  </div>
                  <ArrowRight className="size-5 shrink-0 text-ink-500 transition group-hover:translate-x-1 group-hover:text-saffron-600" />
                </Link>
              </m.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
