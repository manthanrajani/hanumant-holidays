"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { ArrowLeft, ArrowRight, Check, Minus, Plus } from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { useUpcomingMonths } from "@/lib/hooks";
import { cn, unsplash } from "@/lib/utils";
import { EnquiryForm } from "./EnquiryForm";

interface Dest {
  slug: string;
  name: string;
  image: string;
  region: "india" | "international";
}

interface Plan {
  destinations: string[];
  month: string;
  nights: number;
  adults: number;
  children: number;
  occasion: string;
  budget: string;
  hotel: string;
  meal: string;
  interests: string[];
}

const KEY = "hh:trip-plan";
const initial: Plan = { destinations: [], month: "", nights: 6, adults: 2, children: 0, occasion: "Family holiday", budget: "₹25k – ₹50k", hotel: "4★", meal: "Pure veg", interests: [] };

const steps = ["Where", "When", "Who", "Style", "Interests", "Contact"];
const occasions = ["Family holiday", "Honeymoon", "Anniversary", "Pilgrimage", "Friends trip", "Solo", "Corporate / MICE"];
const budgetsPP = ["Under ₹25k", "₹25k – ₹50k", "₹50k – ₹1L", "₹1L+"];
const hotels = ["3★", "4★", "5★", "Luxury / Boutique"];
const meals = ["Pure veg", "Jain", "Veg + Non-veg"];
const interestList = ["Sightseeing", "Temples & spirituality", "Adventure", "Beaches", "Snow & mountains", "Wildlife", "Shopping", "Food trails", "Relaxation & spa", "Culture & heritage"];

function Pill({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn("inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-semibold transition", on ? "bg-navy-900 text-white" : "bg-white text-ink-700 ring-1 ring-sand-200 hover:ring-navy-900/30")}
    >
      {on && <Check className="size-4" />}
      {children}
    </button>
  );
}

function Counter({ label, value, set, min = 0, max = 20 }: { label: string; value: number; set: (n: number) => void; min?: number; max?: number }) {
  return (
    <div className="flex items-center justify-between rounded-2xl bg-white p-4 ring-1 ring-sand-200">
      <span className="font-semibold text-navy-900">{label}</span>
      <span className="flex items-center gap-3">
        <button type="button" aria-label={`Decrease ${label}`} disabled={value <= min} onClick={() => set(value - 1)} className="grid size-9 place-items-center rounded-full ring-1 ring-sand-200 disabled:opacity-30">
          <Minus className="size-4" />
        </button>
        <span className="w-6 text-center text-lg font-semibold tabular-nums">{value}</span>
        <button type="button" aria-label={`Increase ${label}`} disabled={value >= max} onClick={() => set(value + 1)} className="grid size-9 place-items-center rounded-full ring-1 ring-sand-200 disabled:opacity-30">
          <Plus className="size-4" />
        </button>
      </span>
    </div>
  );
}

export function TripPlanner({ destinations }: { destinations: Dest[] }) {
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [plan, setPlan] = useState<Plan>(initial);
  const months = useUpcomingMonths();

  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved) setPlan({ ...initial, ...JSON.parse(saved) });
    } catch {}
  }, []);
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(plan));
  }, [plan]);

  const set = <K extends keyof Plan>(k: K, v: Plan[K]) => setPlan((p) => ({ ...p, [k]: v }));
  const toggleIn = (k: "destinations" | "interests", v: string) =>
    setPlan((p) => ({ ...p, [k]: p[k].includes(v) ? p[k].filter((x) => x !== v) : [...p[k], v] }));

  const go = (n: number) => {
    setDir(n > step ? 1 : -1);
    setStep(n);
    document.getElementById("planner")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const canNext = step !== 0 || plan.destinations.length > 0;

  const destNames = plan.destinations.map((s) => destinations.find((d) => d.slug === s)?.name ?? s);
  const summary = `Custom trip: ${destNames.join(", ") || "Open to suggestions"} · ${plan.month || "flexible month"} · ${plan.nights} nights · ${plan.adults} adults${plan.children ? `, ${plan.children} children` : ""} · ${plan.occasion} · Budget ${plan.budget} pp · ${plan.hotel} hotels · ${plan.meal} · Interests: ${plan.interests.join(", ") || "—"}`;

  return (
    <div id="planner" className="scroll-mt-28 overflow-hidden rounded-[2rem] bg-white shadow-lift ring-1 ring-navy-900/5">
      {/* progress */}
      <div className="border-b border-sand-200 px-6 py-5 md:px-10">
        <ol className="flex items-center gap-2">
          {steps.map((s, i) => (
            <li key={s} className="flex flex-1 items-center gap-2">
              <button
                type="button"
                onClick={() => i < step && go(i)}
                disabled={i > step}
                className={cn(
                  "grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold transition",
                  i < step ? "bg-teal-600 text-white" : i === step ? "bg-saffron-500 text-white ring-4 ring-saffron-100" : "bg-sand-100 text-ink-500",
                )}
                aria-label={`Step ${i + 1}: ${s}`}
                aria-current={i === step ? "step" : undefined}
              >
                {i < step ? <Check className="size-4" /> : i + 1}
              </button>
              <span className={cn("hidden text-sm font-semibold md:block", i === step ? "text-navy-900" : "text-ink-500")}>{s}</span>
              {i < steps.length - 1 && <span className={cn("h-0.5 flex-1 rounded-full", i < step ? "bg-teal-600" : "bg-sand-200")} />}
            </li>
          ))}
        </ol>
      </div>

      <div className="relative min-h-[460px] overflow-hidden px-6 py-8 md:px-10 md:py-10">
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <m.div
            key={step}
            custom={dir}
            initial={{ opacity: 0, x: dir * 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: dir * -40 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            {step === 0 && (
              <>
                <h2 className="font-display text-3xl font-semibold text-navy-900">Where would you like to go?</h2>
                <p className="mt-2 text-ink-700">Pick one or more, or skip if you&apos;d like our suggestions.</p>
                <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  {destinations.map((d) => {
                    const on = plan.destinations.includes(d.slug);
                    return (
                      <button
                        key={d.slug}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggleIn("destinations", d.slug)}
                        className={cn("group relative aspect-[4/3] overflow-hidden rounded-2xl text-left ring-4 transition", on ? "ring-saffron-500" : "ring-transparent")}
                      >
                        <Image src={unsplash(d.image, 400, 60)} alt="" fill sizes="(min-width:1024px) 18vw, 45vw" className="object-cover transition-transform duration-700 group-hover:scale-110" />
                        <span className="absolute inset-0 bg-gradient-to-t from-navy-950/85 to-transparent" />
                        <span className="absolute bottom-2.5 left-3 font-semibold text-white">{d.name}</span>
                        {on && (
                          <span className="absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-saffron-500 text-white">
                            <Check className="size-4" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <button type="button" onClick={() => set("destinations", ["suggest"])} className="mt-5 text-sm font-semibold text-saffron-600 hover:underline">
                  Not sure yet? Suggest destinations for me →
                </button>
              </>
            )}

            {step === 1 && (
              <>
                <h2 className="font-display text-3xl font-semibold text-navy-900">When &amp; for how long?</h2>
                <p className="mt-6 mb-3 text-sm font-bold uppercase tracking-wider text-ink-500">Travel month</p>
                <div className="flex flex-wrap gap-2">
                  <Pill on={plan.month === ""} onClick={() => set("month", "")}>
                    Flexible
                  </Pill>
                  {months.map((mo) => (
                    <Pill key={mo.value} on={plan.month === mo.label} onClick={() => set("month", mo.label)}>
                      {mo.label}
                    </Pill>
                  ))}
                </div>
                <p className="mt-8 mb-3 text-sm font-bold uppercase tracking-wider text-ink-500">Number of nights: {plan.nights}</p>
                <input
                  type="range"
                  min={2}
                  max={20}
                  value={plan.nights}
                  onChange={(e) => set("nights", Number(e.target.value))}
                  className="w-full max-w-lg accent-[var(--color-saffron-500)]"
                  aria-label="Number of nights"
                />
              </>
            )}

            {step === 2 && (
              <>
                <h2 className="font-display text-3xl font-semibold text-navy-900">Who&apos;s travelling?</h2>
                <div className="mt-6 grid max-w-xl gap-3">
                  <Counter label="Adults" value={plan.adults} set={(n) => set("adults", n)} min={1} max={60} />
                  <Counter label="Children (under 12)" value={plan.children} set={(n) => set("children", n)} max={20} />
                </div>
                <p className="mt-8 mb-3 text-sm font-bold uppercase tracking-wider text-ink-500">Occasion</p>
                <div className="flex flex-wrap gap-2">
                  {occasions.map((o) => (
                    <Pill key={o} on={plan.occasion === o} onClick={() => set("occasion", o)}>
                      {o}
                    </Pill>
                  ))}
                </div>
              </>
            )}

            {step === 3 && (
              <>
                <h2 className="font-display text-3xl font-semibold text-navy-900">Your travel style</h2>
                {[
                  { title: "Budget per person", list: budgetsPP, key: "budget" as const },
                  { title: "Hotel category", list: hotels, key: "hotel" as const },
                  { title: "Meal preference", list: meals, key: "meal" as const },
                ].map((g) => (
                  <div key={g.key}>
                    <p className="mt-7 mb-3 text-sm font-bold uppercase tracking-wider text-ink-500">{g.title}</p>
                    <div className="flex flex-wrap gap-2">
                      {g.list.map((v) => (
                        <Pill key={v} on={plan[g.key] === v} onClick={() => set(g.key, v)}>
                          {v}
                        </Pill>
                      ))}
                    </div>
                  </div>
                ))}
              </>
            )}

            {step === 4 && (
              <>
                <h2 className="font-display text-3xl font-semibold text-navy-900">What do you love doing?</h2>
                <p className="mt-2 text-ink-700">Choose as many as you like.</p>
                <div className="mt-6 flex flex-wrap gap-2">
                  {interestList.map((v) => (
                    <Pill key={v} on={plan.interests.includes(v)} onClick={() => toggleIn("interests", v)}>
                      {v}
                    </Pill>
                  ))}
                </div>
              </>
            )}

            {step === 5 && (
              <div className="grid gap-10 lg:grid-cols-[1fr_1.2fr]">
                <div>
                  <h2 className="font-display text-3xl font-semibold text-navy-900">Almost there!</h2>
                  <p className="mt-2 text-ink-700">Here&apos;s your trip brief. Our expert will send 2–3 tailored options within a few hours.</p>
                  <dl className="mt-6 space-y-3 rounded-2xl bg-sand-50 p-5 text-sm">
                    {[
                      ["Destinations", destNames.join(", ") || "Open to suggestions"],
                      ["When", `${plan.month || "Flexible"} · ${plan.nights} nights`],
                      ["Travellers", `${plan.adults} adults${plan.children ? `, ${plan.children} children` : ""} · ${plan.occasion}`],
                      ["Style", `${plan.budget} pp · ${plan.hotel} · ${plan.meal}`],
                      ["Interests", plan.interests.join(", ") || "—"],
                    ].map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-4 border-b border-dashed border-sand-200 pb-2 last:border-0">
                        <dt className="text-ink-500">{k}</dt>
                        <dd className="text-right font-semibold text-navy-900">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
                <EnquiryForm
                  type="custom"
                  prefill={{ destination: destNames.join(", "), travellers: plan.adults + plan.children, message: summary }}
                  extra={{ plan }}
                  submitLabel="Send my trip request"
                />
              </div>
            )}
          </m.div>
        </AnimatePresence>
      </div>

      {step < 5 && (
        <div className="flex items-center justify-between border-t border-sand-200 px-6 py-5 md:px-10">
          <button type="button" onClick={() => go(step - 1)} disabled={step === 0} className={buttonClass("ghost", "md", "disabled:invisible")}>
            <ArrowLeft className="size-4" /> Back
          </button>
          <button type="button" onClick={() => go(step + 1)} disabled={!canNext} className={buttonClass("primary", "md")}>
            Continue <ArrowRight className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
}
