"use client";

import { CalendarCheck, Minus, Phone, Plus, ShieldCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { useEnquiry } from "@/components/forms/EnquiryContext";
import { buttonClass } from "@/components/ui/button";
import { WhatsAppIcon } from "@/components/ui/icons";
import type { Departure } from "@/lib/types";
import { cn, discountPercent, emiFrom, formatDate, formatINR, whatsappLink } from "@/lib/utils";
import { useSite } from "@/components/layout/SiteContext";

type Sharing = "twin" | "triple" | "single";
const GST = 0.05;
const DEPOSIT = 0.25;

function Stepper({ label, hint, value, min, max, onChange }: { label: string; hint: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center justify-between py-2">
      <div>
        <p className="font-semibold text-navy-900">{label}</p>
        <p className="text-xs text-ink-500">{hint}</p>
      </div>
      <div className="flex items-center gap-3">
        <button type="button" aria-label={`Fewer ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)} className="grid size-9 place-items-center rounded-full ring-1 ring-sand-200 transition hover:ring-navy-900/40 disabled:opacity-30">
          <Minus className="size-4" />
        </button>
        <span className="w-5 text-center font-semibold tabular-nums" aria-live="polite">
          {value}
        </span>
        <button type="button" aria-label={`More ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)} className="grid size-9 place-items-center rounded-full ring-1 ring-sand-200 transition hover:ring-navy-900/40 disabled:opacity-30">
          <Plus className="size-4" />
        </button>
      </div>
    </div>
  );
}

export function BookingWidget({
  slug,
  title,
  basePrice,
  originalPrice,
  departures,
}: {
  slug: string;
  title: string;
  basePrice: number;
  originalPrice?: number | null;
  departures: Departure[];
}) {
  const site = useSite();
  const available = departures.filter((d) => d.status !== "sold_out");
  const [depId, setDepId] = useState(available[0]?.id ?? "");
  const [sharing, setSharing] = useState<Sharing>("twin");
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const { open } = useEnquiry();
  const dep = departures.find((d) => d.id === depId);
  const off = discountPercent(basePrice, originalPrice);

  const quote = useMemo(() => {
    if (!dep) return null;
    const per = sharing === "twin" ? dep.price_twin : sharing === "triple" ? dep.price_triple : dep.price_single;
    const base = per * adults + dep.price_child * children;
    const gst = Math.round(base * GST);
    const total = base + gst;
    return { per, base, gst, total, deposit: Math.round(total * DEPOSIT) };
  }, [dep, sharing, adults, children]);

  const summary = dep
    ? `${title} · ${formatDate(dep.start_date)} · ${adults} adult${adults > 1 ? "s" : ""}${children ? `, ${children} child` : ""} · ${sharing} sharing${quote ? ` · est. ${formatINR(quote.total)}` : ""}`
    : title;

  return (
    <div id="book" className="overflow-hidden rounded-3xl bg-white shadow-lift ring-1 ring-navy-900/5">
      <div className="bg-navy-900 px-6 py-5 text-white">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wider text-white/60">Starting from</p>
            <p className="mt-1 flex items-baseline gap-2">
              <span className="font-display text-3xl font-semibold">{formatINR(basePrice)}</span>
              {originalPrice && <span className="text-white/50 line-through">{formatINR(originalPrice)}</span>}
            </p>
            <p className="text-xs text-white/60">per person · twin sharing · EMI from {formatINR(emiFrom(basePrice))}/mo</p>
          </div>
          {off > 0 && <span className="rounded-full bg-saffron-600 px-3 py-1 text-xs font-bold">Save {off}%</span>}
        </div>
      </div>

      <div className="space-y-5 p-6">
        <label className="block">
          <span className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink-500">
            <CalendarCheck className="size-3.5 text-saffron-500" /> Departure date
          </span>
          <select
            value={depId}
            onChange={(e) => setDepId(e.target.value)}
            className="h-12 w-full rounded-xl border border-sand-200 bg-white px-3 font-semibold text-navy-900 outline-none focus:border-saffron-500"
          >
            {departures.map((d) => (
              <option key={d.id} value={d.id} disabled={d.status === "sold_out"}>
                {formatDate(d.start_date)} · {d.status === "sold_out" ? "Sold out" : `${formatINR(d.price_twin)} · ${d.seats_left} seats`}
              </option>
            ))}
          </select>
          {dep && dep.status === "filling_fast" && <p className="mt-1.5 text-xs font-semibold text-red-600">🔥 Filling fast: only {dep.seats_left} seats left</p>}
        </label>

        <div>
          <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink-500">Room sharing</span>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-sand-100 p-1">
            {(["twin", "triple", "single"] as Sharing[]).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={sharing === s}
                onClick={() => setSharing(s)}
                className={cn("rounded-lg py-2 text-sm font-semibold capitalize transition", sharing === s ? "bg-white text-navy-900 shadow-sm" : "text-ink-700")}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-sand-100 rounded-xl border border-sand-200 px-4">
          <Stepper label="Adults" hint="12+ years" value={adults} min={1} max={12} onChange={setAdults} />
          <Stepper label="Children" hint="5–11 years" value={children} min={0} max={8} onChange={setChildren} />
        </div>

        {quote && (
          <div className="rounded-xl bg-sand-50 p-4 text-sm">
          <dl className="space-y-2">
            <div className="flex justify-between text-ink-700">
              <dt>
                {formatINR(quote.per)} × {adults} adult{adults > 1 && "s"}
                {children > 0 && ` + ${children} child`}
              </dt>
              <dd>{formatINR(quote.base)}</dd>
            </div>
            <div className="flex justify-between text-ink-700">
              <dt>GST (5%)</dt>
              <dd>{formatINR(quote.gst)}</dd>
            </div>
            <div className="flex justify-between border-t border-sand-200 pt-2 text-base font-bold text-navy-900">
              <dt>Total</dt>
              <dd>{formatINR(quote.total)}</dd>
            </div>
          </dl>
            <p className="mt-2 text-xs text-teal-700">Reserve today with just {formatINR(quote.deposit)} (25%)</p>
          </div>
        )}

        <div className="grid gap-2">
          <button
            type="button"
            disabled={!dep}
            onClick={() => open({ package_slug: slug, title, message: `Booking request: ${summary}`, travellers: adults + children, travel_month: dep?.start_date.slice(0, 7) })}
            className={buttonClass("primary", "lg", "w-full")}
          >
            Book now: reserve seats
          </button>
          <div className="grid grid-cols-2 gap-2">
            <a href={whatsappLink(`Hi Hanumant Holidays, I'd like to book: ${summary}`, site.whatsapp)} target="_blank" rel="noopener noreferrer" className={buttonClass("whatsapp", "md")}>
              <WhatsAppIcon className="size-4" /> WhatsApp
            </a>
            <a href={site.phoneHref} className={buttonClass("outline", "md")}>
              <Phone className="size-4" /> Call
            </a>
          </div>
        </div>
        <p className="flex items-center justify-center gap-1.5 text-xs text-ink-500">
          <ShieldCheck className="size-4 text-teal-600" /> Secure booking · No hidden charges
        </p>
      </div>
    </div>
  );
}

export function MobileBookBar({ basePrice, originalPrice }: { basePrice: number; originalPrice?: number | null }) {
  return (
    <div data-bookbar className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-4 border-t border-sand-200 bg-white/95 px-5 py-3 backdrop-blur-xl lg:hidden">
      <div>
        {originalPrice && <p className="text-xs text-ink-500 line-through">{formatINR(originalPrice)}</p>}
        <p className="text-xl font-bold leading-tight text-navy-900">
          {formatINR(basePrice)} <span className="text-xs font-normal text-ink-500">/ person</span>
        </p>
      </div>
      <a href="#book" className={buttonClass("primary", "md")}>
        Check dates &amp; book
      </a>
    </div>
  );
}
