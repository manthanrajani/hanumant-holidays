"use client";

import * as m from "motion/react-m";
import { CalendarDays, Clock, IndianRupee, MapPin, Search } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useId, useMemo, useRef, useState } from "react";
import { CustomTripQuickForm } from "@/components/forms/CustomTripQuickForm";
import { buttonClass } from "@/components/ui/button";
import { useUpcomingMonths } from "@/lib/hooks";
import { cn, unsplash } from "@/lib/utils";

export interface SearchItem {
  type: "destination" | "package";
  title: string;
  subtitle: string;
  slug: string;
  image: string;
}

const tabs = [
  { key: "all", label: "Holiday packages" },
  { key: "group", label: "Group tours" },
  { key: "pilgrimage", label: "Yatra" },
  { key: "honeymoon", label: "Honeymoon" },
  { key: "custom", label: "Customized tour" },
] as const;

const durations = [
  { v: "", l: "Any" },
  { v: "1-5", l: "1–5 days" },
  { v: "6-8", l: "6–8 days" },
  { v: "9-12", l: "9–12 days" },
  { v: "13+", l: "13+ days" },
];

const budgets = [
  { v: "", l: "Any budget" },
  { v: "0-20000", l: "Under ₹20,000" },
  { v: "20000-40000", l: "₹20,000 – ₹40,000" },
  { v: "40000-75000", l: "₹40,000 – ₹75,000" },
  { v: "75000-", l: "₹75,000+" },
];

export function SearchCard({ index }: { index: SearchItem[] }) {
  const router = useRouter();
  const months = useUpcomingMonths();
  const [tab, setTab] = useState<(typeof tabs)[number]["key"]>("all");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<SearchItem | null>(null);
  const [focus, setFocus] = useState(false);
  const [active, setActive] = useState(0);
  const [month, setMonth] = useState("");
  const [duration, setDuration] = useState("");
  const [budget, setBudget] = useState("");
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    const pool = s
      ? index.filter((x) => (x.title + " " + x.subtitle).toLowerCase().includes(s))
      : index.filter((x) => x.type === "destination").slice(0, 6);
    return pool.slice(0, 7);
  }, [q, index]);

  const choose = (item: SearchItem) => {
    if (item.type === "package") {
      router.push(`/tours/${item.slug}`);
      return;
    }
    setPicked(item);
    setQ(item.title);
    setFocus(false);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const p = new URLSearchParams();
    if (picked) p.set("destination", picked.slug);
    else if (q.trim()) p.set("q", q.trim());
    if (month) p.set("month", month);
    if (duration) p.set("duration", duration);
    if (budget) {
      const [min, max] = budget.split("-");
      if (min && min !== "0") p.set("min_price", min);
      if (max) p.set("max_price", max);
    }
    if (tab === "group") p.set("tour_type", "group");
    if (tab === "pilgrimage" || tab === "honeymoon") p.set("theme", tab);
    router.push(`/tours${p.size ? `?${p}` : ""}`);
  };

  const showList = focus && results.length > 0;
  const destinationNames = useMemo(() => index.filter((x) => x.type === "destination").map((x) => x.title), [index]);

  return (
    <m.div
      initial={{ opacity: 0, y: 40 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 70, damping: 16, delay: 0.85 }}
      className="mx-auto max-w-6xl rounded-[1.75rem] bg-white/95 p-3 shadow-[0_30px_80px_-20px_rgb(6_26_43/0.45)] ring-1 ring-black/5 backdrop-blur-xl md:p-4"
    >
      <div role="tablist" aria-label="Trip type" className="no-scrollbar grid grid-cols-2 gap-1 px-1 pb-3 sm:flex sm:overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t.key}
            role="tab"
            type="button"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              "relative shrink-0 whitespace-nowrap rounded-full px-3 py-2 text-sm font-semibold transition sm:px-4",
              t.key === "custom" && "col-span-2 sm:col-span-1",
              tab === t.key ? "bg-navy-900 text-white" : "text-ink-700 hover:bg-sand-100",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "custom" ? (
        <CustomTripQuickForm destinations={destinationNames} />
      ) : (
      <form onSubmit={submit} className="grid gap-2 md:grid-cols-[1.6fr_1fr_1fr_1fr_auto] md:gap-0 md:rounded-2xl md:bg-sand-50 md:p-2">
        {/* destination typeahead */}
        <div className="relative rounded-2xl bg-sand-50 md:bg-transparent">
          <label htmlFor="hs-dest" className="flex items-center gap-1.5 px-4 pt-3 text-[11px] font-bold uppercase tracking-wider text-ink-700">
            <MapPin className="size-3.5 text-saffron-500" /> Where to?
          </label>
          <input
            ref={inputRef}
            id="hs-dest"
            role="combobox"
            aria-expanded={showList}
            aria-controls={listId}
            aria-autocomplete="list"
            autoComplete="off"
            value={q}
            placeholder="Kashmir, Dubai, Char Dham…"
            onChange={(e) => {
              setQ(e.target.value);
              setPicked(null);
              setActive(0);
            }}
            onFocus={() => setFocus(true)}
            onBlur={() => setTimeout(() => setFocus(false), 150)}
            onKeyDown={(e) => {
              if (!showList) return;
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => (a + 1) % results.length);
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => (a - 1 + results.length) % results.length);
              } else if (e.key === "Enter" && results[active] && !picked) {
                e.preventDefault();
                choose(results[active]);
              }
            }}
            className="h-11 w-full bg-transparent px-4 pb-2 text-base font-semibold text-navy-900 outline-none placeholder:font-normal placeholder:text-ink-500/70"
          />
          {showList && (
            <ul
              id={listId}
              role="listbox"
              data-lenis-prevent
              className="absolute left-0 right-0 top-full z-30 mt-2 max-h-96 overflow-auto rounded-2xl bg-white p-2 shadow-lift ring-1 ring-black/5 md:right-auto md:w-[420px]"
            >
              {!q && <li className="px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wider text-ink-700">Popular destinations</li>}
              {results.map((r, k) => (
                <li
                  key={r.type + r.slug}
                  role="option"
                  aria-selected={k === active}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    choose(r);
                  }}
                  onMouseEnter={() => setActive(k)}
                  className={cn("flex cursor-pointer items-center gap-3 rounded-xl p-2", k === active && "bg-sand-50")}
                >
                  <span className="relative size-11 shrink-0 overflow-hidden rounded-lg">
                    <Image src={unsplash(r.image, 120, 60)} alt="" fill sizes="44px" className="object-cover" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-navy-900">{r.title}</span>
                    <span className="block truncate text-xs text-ink-500">
                      {r.type === "package" ? "Package · " : ""}
                      {r.subtitle}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <SelectBox icon={<CalendarDays className="size-3.5 text-saffron-500" />} label="When?" value={month} onChange={setMonth}>
          <option value="">Any month</option>
          {months.map((mo) => (
            <option key={mo.value} value={mo.value}>
              {mo.label}
            </option>
          ))}
        </SelectBox>
        <SelectBox icon={<Clock className="size-3.5 text-saffron-500" />} label="Duration" value={duration} onChange={setDuration}>
          {durations.map((d) => (
            <option key={d.v} value={d.v}>
              {d.l}
            </option>
          ))}
        </SelectBox>
        <SelectBox icon={<IndianRupee className="size-3.5 text-saffron-500" />} label="Budget (pp)" value={budget} onChange={setBudget}>
          {budgets.map((b) => (
            <option key={b.v} value={b.v}>
              {b.l}
            </option>
          ))}
        </SelectBox>

        <button type="submit" className={buttonClass("primary", "lg", "h-full min-h-14 rounded-2xl md:ml-2")}>
          <Search className="size-5" /> Search
        </button>
      </form>
      )}
    </m.div>
  );
}

function SelectBox({
  icon,
  label,
  value,
  onChange,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <div className="rounded-2xl bg-sand-50 md:rounded-none md:border-l md:border-sand-200 md:bg-transparent">
      <label htmlFor={id} className="flex items-center gap-1.5 px-4 pt-3 text-[11px] font-bold uppercase tracking-wider text-ink-700">
        {icon} {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full cursor-pointer appearance-none bg-transparent px-4 pb-2 text-base font-semibold text-navy-900 outline-none"
      >
        {children}
      </select>
    </div>
  );
}
