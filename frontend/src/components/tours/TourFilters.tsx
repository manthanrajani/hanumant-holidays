"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { Check, SlidersHorizontal, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { buttonClass } from "@/components/ui/button";
import { filtersToQuery } from "@/lib/filters";
import { useUpcomingMonths } from "@/lib/hooks";
import type { PackageFilters, Theme } from "@/lib/types";
import { cn, formatINR } from "@/lib/utils";

interface Opt {
  value: string;
  label: string;
}

const durations: Opt[] = [
  { value: "1-5", label: "Up to 5 days" },
  { value: "6-8", label: "6 – 8 days" },
  { value: "9-12", label: "9 – 12 days" },
  { value: "13+", label: "13+ days" },
];
const budgets = [
  { min: undefined, max: 20000, label: "Under ₹20,000" },
  { min: 20000, max: 40000, label: "₹20,000 – ₹40,000" },
  { min: 40000, max: 75000, label: "₹40,000 – ₹75,000" },
  { min: 75000, max: undefined, label: "Above ₹75,000" },
];
const tourTypes: Opt[] = [
  { value: "group", label: "Group tour" },
  { value: "private", label: "Private tour" },
];
const sorts: Opt[] = [
  { value: "recommended", label: "Recommended" },
  { value: "popular", label: "Most popular" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
  { value: "duration", label: "Shortest first" },
  { value: "rating", label: "Top rated" },
];

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="border-b border-sand-200 py-5 last:border-0">
      <legend className="mb-3 text-xs font-bold uppercase tracking-[0.14em] text-ink-500">{title}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium transition",
        active ? "bg-navy-900 text-white" : "bg-sand-50 text-ink-700 ring-1 ring-sand-200 hover:ring-navy-900/30",
      )}
    >
      {active && <Check className="size-3.5" />}
      {children}
    </button>
  );
}

export function useFilterNav(current: PackageFilters) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const go = (patch: Partial<PackageFilters>) => {
    const next = { ...current, ...patch, page: patch.page };
    const q = filtersToQuery(next);
    start(() => router.push(`/tours${q ? `?${q}` : ""}`, { scroll: false }));
  };
  return { go, pending };
}

function FilterBody({
  current,
  themes,
  destinations,
  go,
}: {
  current: PackageFilters;
  themes: Theme[];
  destinations: Opt[];
  go: (p: Partial<PackageFilters>) => void;
}) {
  const months = useUpcomingMonths();
  const toggle = <K extends keyof PackageFilters>(k: K, v: PackageFilters[K]) => go({ [k]: current[k] === v ? undefined : v } as Partial<PackageFilters>);
  return (
    <div>
      <Group title="Region">
        <Chip active={!current.region} onClick={() => go({ region: undefined })}>
          All
        </Chip>
        <Chip active={current.region === "india"} onClick={() => toggle("region", "india")}>
          Domestic
        </Chip>
        <Chip active={current.region === "international"} onClick={() => toggle("region", "international")}>
          International
        </Chip>
      </Group>
      <Group title="Destination">
        <select
          value={current.destination ?? ""}
          onChange={(e) => go({ destination: e.target.value || undefined })}
          className="h-11 w-full rounded-xl border border-sand-200 bg-white px-3 text-sm font-medium text-navy-900 outline-none focus:border-saffron-500"
        >
          <option value="">All destinations</option>
          {destinations.map((d) => (
            <option key={d.value} value={d.value}>
              {d.label}
            </option>
          ))}
        </select>
      </Group>
      <Group title="Theme">
        {themes.map((t) => (
          <Chip key={t.slug} active={current.theme === t.slug} onClick={() => toggle("theme", t.slug)}>
            {t.name}
          </Chip>
        ))}
      </Group>
      <Group title="Duration">
        {durations.map((d) => (
          <Chip key={d.value} active={current.duration === d.value} onClick={() => toggle("duration", d.value as PackageFilters["duration"])}>
            {d.label}
          </Chip>
        ))}
      </Group>
      <Group title="Budget per person">
        {budgets.map((b) => {
          const active = current.min_price === b.min && current.max_price === b.max;
          return (
            <Chip
              key={b.label}
              active={active}
              onClick={() => go(active ? { min_price: undefined, max_price: undefined } : { min_price: b.min, max_price: b.max })}
            >
              {b.label}
            </Chip>
          );
        })}
      </Group>
      <Group title="Departure month">
        <select
          value={current.month ?? ""}
          onChange={(e) => go({ month: e.target.value || undefined })}
          className="h-11 w-full rounded-xl border border-sand-200 bg-white px-3 text-sm font-medium text-navy-900 outline-none focus:border-saffron-500"
        >
          <option value="">Any month</option>
          {months.map((mo) => (
            <option key={mo.value} value={mo.value}>
              {mo.label}
            </option>
          ))}
        </select>
      </Group>
      <Group title="Tour type">
        {tourTypes.map((t) => (
          <Chip key={t.value} active={current.tour_type === t.value} onClick={() => toggle("tour_type", t.value as PackageFilters["tour_type"])}>
            {t.label}
          </Chip>
        ))}
      </Group>
    </div>
  );
}

export function TourFilters({
  current,
  themes,
  destinations,
  total,
}: {
  current: PackageFilters;
  themes: Theme[];
  destinations: Opt[];
  total: number;
}) {
  const { go, pending } = useFilterNav(current);
  const [open, setOpen] = useState(false);
  const activeCount = [current.region, current.destination, current.theme, current.duration, current.min_price ?? current.max_price, current.month, current.tour_type, current.q].filter(
    Boolean,
  ).length;

  return (
    <>
      {/* Desktop sidebar */}
      <aside aria-label="Filters" className="hidden lg:block">
        <div data-lenis-prevent className="sticky top-28 max-h-[calc(100dvh-8rem)] overflow-y-auto rounded-3xl bg-white p-6 shadow-soft ring-1 ring-navy-900/5">
          <div className="flex items-center justify-between">
            <p className="font-display text-xl font-semibold text-navy-900">Filters</p>
            {activeCount > 0 && (
              <button type="button" onClick={() => go({ region: undefined, destination: undefined, theme: undefined, duration: undefined, min_price: undefined, max_price: undefined, month: undefined, tour_type: undefined, q: undefined })} className="text-sm font-semibold text-saffron-600 hover:underline">
                Clear all
              </button>
            )}
          </div>
          <div className={cn("transition-opacity", pending && "opacity-60")}>
            <FilterBody current={current} themes={themes} destinations={destinations} go={go} />
          </div>
        </div>
      </aside>

      {/* Mobile trigger + bottom sheet */}
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Trigger className={buttonClass("outline", "md", "lg:hidden")}>
          <SlidersHorizontal className="size-4" /> Filters {activeCount > 0 && <span className="grid size-5 place-items-center rounded-full bg-saffron-500 text-[11px] text-white">{activeCount}</span>}
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[80] bg-navy-950/50 backdrop-blur-sm" />
          <Dialog.Content data-lenis-prevent className="fixed inset-x-0 bottom-0 z-[90] flex max-h-[88dvh] flex-col rounded-t-3xl bg-white outline-none data-[state=open]:animate-[sheetUp_.4s_cubic-bezier(.22,1,.36,1)]">
            <div className="flex items-center justify-between border-b border-sand-200 px-5 py-4">
              <Dialog.Title className="font-display text-xl font-semibold text-navy-900">Filters</Dialog.Title>
              <Dialog.Description className="sr-only">Narrow down tour packages</Dialog.Description>
              <Dialog.Close className="grid size-10 place-items-center rounded-full bg-sand-100" aria-label="Close filters">
                <X className="size-5" />
              </Dialog.Close>
            </div>
            <div className="flex-1 overflow-y-auto px-5">
              <FilterBody current={current} themes={themes} destinations={destinations} go={go} />
            </div>
            <div className="border-t border-sand-200 p-4">
              <Dialog.Close className={buttonClass("primary", "lg", "w-full")}>Show {total} tours</Dialog.Close>
            </div>
            <style>{`@keyframes sheetUp{from{transform:translateY(100%)}to{transform:none}}`}</style>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

export function SortSelect({ current }: { current: PackageFilters }) {
  const { go } = useFilterNav(current);
  return (
    <label className="flex items-center gap-2 text-sm text-ink-700">
      <span className="hidden sm:inline">Sort by</span>
      <select
        aria-label="Sort tours"
        value={current.sort ?? "recommended"}
        onChange={(e) => go({ sort: e.target.value === "recommended" ? undefined : (e.target.value as PackageFilters["sort"]) })}
        className="h-11 rounded-full border border-navy-900/15 bg-white px-4 font-semibold text-navy-900 outline-none focus:border-saffron-500"
      >
        {sorts.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ActiveChips({ current, labels }: { current: PackageFilters; labels: Record<string, string> }) {
  const { go } = useFilterNav(current);
  const chips: { key: string; label: string; clear: Partial<PackageFilters> }[] = [];
  if (current.q) chips.push({ key: "q", label: `“${current.q}”`, clear: { q: undefined } });
  if (current.region) chips.push({ key: "region", label: current.region === "india" ? "Domestic" : "International", clear: { region: undefined } });
  if (current.destination) chips.push({ key: "dest", label: labels[current.destination] ?? current.destination, clear: { destination: undefined } });
  if (current.theme) chips.push({ key: "theme", label: labels[current.theme] ?? current.theme, clear: { theme: undefined } });
  if (current.duration) chips.push({ key: "dur", label: `${current.duration} days`, clear: { duration: undefined } });
  if (current.min_price || current.max_price)
    chips.push({
      key: "price",
      label: `${current.min_price ? formatINR(current.min_price) : "₹0"} – ${current.max_price ? formatINR(current.max_price) : "any"}`,
      clear: { min_price: undefined, max_price: undefined },
    });
  if (current.month) chips.push({ key: "month", label: current.month, clear: { month: undefined } });
  if (current.tour_type) chips.push({ key: "type", label: current.tour_type === "group" ? "Group tour" : "Private tour", clear: { tour_type: undefined } });
  if (!chips.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {chips.map((c) => (
        <button
          key={c.key}
          type="button"
          onClick={() => go(c.clear)}
          className="inline-flex items-center gap-1.5 rounded-full bg-saffron-50 px-3 py-1.5 text-sm font-medium text-saffron-600 ring-1 ring-saffron-100 transition hover:bg-saffron-100"
        >
          {c.label} <X className="size-3.5" />
        </button>
      ))}
    </div>
  );
}
