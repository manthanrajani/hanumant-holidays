"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { ChevronDown, Copy, Loader2, Send } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { useSite } from "@/components/layout/SiteContext";
import { buttonClass } from "@/components/ui/button";
import { WhatsAppIcon } from "@/components/ui/icons";
import { enquirySchema, submitEnquiry } from "@/lib/enquiry";
import { cn, whatsappLink } from "@/lib/utils";
import { Field, inputClass } from "./EnquiryForm";

export interface TourDestination {
  slug: string;
  name: string;
  region: "india" | "international";
}

const OTHER = "__other";

export const BUDGETS = ["Under ₹25,000", "₹25,000 – ₹50,000", "₹50,000 – ₹75,000", "₹75,000 – ₹1,00,000", "₹1,00,000 – ₹1,50,000", "₹1,50,000+"];
// Kept under 20 characters: they are stored as the enquiry's hotel category.
export const STAYS = ["Budget", "3-star", "4-star", "5-star / Luxury", "Boutique / Homestay"];
export const VEHICLES = [
  "No preference",
  "Sedan (Dzire, Etios)",
  "SUV (Innova, Ertiga)",
  "Innova Crysta",
  "Tempo Traveller",
  "Urbania",
  "Mini bus",
  "Large coach",
  "Train + local cab",
  "Flights + local cab",
];

const selectClass = cn(inputClass, "cursor-pointer appearance-none pr-10");
const areaClass = cn(inputClass, "h-auto min-h-28 resize-y py-3");

const schema = z
  .object({
    name: enquirySchema.shape.name,
    phone: enquirySchema.shape.phone,
    email: z.string().trim().min(1, "Please enter your email").email("Enter a valid email"),
    destination: z.string().min(1, "Choose where you want to go"),
    other_destination: z.string().trim().max(120).optional(),
    departure: z.string().min(1, "Pick a departure date"),
    nights: z.coerce.number({ message: "Enter the number of nights" }).int().min(1, "Enter the number of nights").max(60, "60 nights at most"),
    adults: z.coerce.number().int().min(1).max(15),
    children: z.coerce.number().int().min(0).max(15),
    budget: z.string().min(1, "Choose a budget"),
    stay: z.string().min(1, "Choose a hotel type"),
    vehicle: z.string().optional(),
    requirements: z.string().trim().max(800).optional(),
    description: z.string().trim().max(1000).optional(),
    website: z.string().max(0).optional(),
  })
  .refine((v) => v.destination !== OTHER || (v.other_destination ?? "").length >= 2, {
    path: ["other_destination"],
    message: "Tell us the destination",
  });

type Input = z.input<typeof schema>;

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** The Customized Tour page's form. Sends a "custom" enquiry, which lands on Admin → Custom trips. */
export function CustomTourForm({ destinations }: { destinations: TourDestination[] }) {
  const site = useSite();
  const [result, setResult] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<Input>({
    resolver: zodResolver(schema),
    defaultValues: { destination: "", adults: 2, children: 0, budget: "", stay: "", vehicle: "No preference", nights: "" as unknown as number },
  });
  const destination = useWatch({ control, name: "destination" });

  const onSubmit = handleSubmit(async (raw) => {
    try {
      const v = schema.parse(raw);
      const picked = destinations.find((d) => d.slug === v.destination);
      const place = picked ? picked.name : (v.other_destination ?? "");
      const message = [v.requirements && `Special requirements: ${v.requirements}`, v.description && `Trip description: ${v.description}`].filter(Boolean).join("\n\n");
      const res = await submitEnquiry({
        type: "custom",
        name: v.name,
        phone: v.phone,
        email: v.email,
        destination: place,
        destinations: picked ? [picked.slug] : [],
        travel_date_from: v.departure,
        adults: v.adults,
        children: v.children,
        hotel_category: v.stay,
        message: message || undefined,
        extra: {
          form: "customized-tour",
          vehicle: v.vehicle && v.vehicle !== "No preference" ? v.vehicle : undefined,
          plan: { nights: v.nights, budget: v.budget },
        },
      });
      setResult(res.reference_id);
      document.getElementById("custom-tour-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong");
    }
  });

  const groups = [
    { label: "Domestic", items: destinations.filter((d) => d.region === "india") },
    { label: "International", items: destinations.filter((d) => d.region === "international") },
  ];

  return (
    <div id="custom-tour-form" className="scroll-mt-28 overflow-hidden rounded-[2rem] bg-white shadow-lift ring-1 ring-navy-900/5">
      <div className="border-b border-sand-200 bg-sand-50/70 px-6 py-6 md:px-10">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-saffron-600">Free · no obligation</p>
        <h2 className="font-display mt-1 text-3xl text-navy-900 md:text-4xl">Create your perfect trip</h2>
        <p className="mt-2 text-ink-700">Fill in the form and a Hanumant expert will design your itinerary and call you back.</p>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {result ? (
          <m.div key="done" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center px-6 py-14 text-center">
            <div className="grid size-20 place-items-center rounded-full bg-teal-50">
              <svg aria-hidden viewBox="0 0 52 52" className="size-12 text-teal-600" fill="none" stroke="currentColor" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round">
                <m.path d="M14 27l8 8 16-17" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.5, delay: 0.2 }} />
              </svg>
            </div>
            <h3 className="font-display mt-5 text-3xl text-navy-900">Thank you! Your trip request is in.</h3>
            <p className="mt-2 max-w-md text-ink-700">Our travel expert will call you with a tailored itinerary and quote. Your reference ID:</p>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(result);
                toast.success("Reference ID copied");
              }}
              className="mt-3 inline-flex items-center gap-2 rounded-xl border-2 border-dashed border-saffron-400 bg-saffron-50 px-5 py-3 font-mono text-lg font-bold tracking-wide text-navy-900 transition hover:bg-saffron-100"
            >
              {result}
              <Copy className="size-4 text-saffron-600" />
            </button>
            <a
              href={whatsappLink(`Hi Hanumant Holidays, my customized tour reference is ${result}.`, site.whatsapp)}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClass("whatsapp", "md", "mt-6")}
            >
              <WhatsAppIcon className="size-5" /> Continue on WhatsApp
            </a>
          </m.div>
        ) : (
          <m.form key="form" onSubmit={onSubmit} noValidate className="space-y-8 px-6 py-8 md:px-10 md:py-10" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <input type="text" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden {...register("website")} />

            <fieldset>
              <legend className="mb-4 text-sm font-bold uppercase tracking-wider text-navy-900">1. Your details</legend>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Full name *" error={errors.name?.message}>
                  <input className={inputClass} autoComplete="name" placeholder="e.g. Priya Mehta" aria-invalid={!!errors.name} {...register("name")} />
                </Field>
                <Field label="Mobile number *" error={errors.phone?.message}>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-medium text-ink-500">+91</span>
                    <input className={cn(inputClass, "pl-12")} inputMode="tel" autoComplete="tel-national" placeholder="98765 43210" aria-invalid={!!errors.phone} {...register("phone")} />
                  </div>
                </Field>
                <Field label="Email *" error={errors.email?.message} className="sm:col-span-2 lg:col-span-1">
                  <input className={inputClass} type="email" autoComplete="email" placeholder="you@example.com" aria-invalid={!!errors.email} {...register("email")} />
                </Field>
              </div>
            </fieldset>

            <fieldset>
              <legend className="mb-4 text-sm font-bold uppercase tracking-wider text-navy-900">2. Your trip</legend>
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <Field label="Destination *" error={errors.destination?.message} className="col-span-2">
                  <Select aria-invalid={!!errors.destination} {...register("destination")}>
                    <option value="">Choose a destination</option>
                    {groups.map((g) =>
                      g.items.length ? (
                        <optgroup key={g.label} label={g.label}>
                          {g.items.map((d) => (
                            <option key={d.slug} value={d.slug}>
                              {d.name}
                            </option>
                          ))}
                        </optgroup>
                      ) : null,
                    )}
                    <option value={OTHER}>Other / more than one place</option>
                  </Select>
                </Field>
                {destination === OTHER ? (
                  <Field label="Which places? *" error={errors.other_destination?.message} className="col-span-2">
                    <input className={inputClass} placeholder="e.g. Kashmir and Ladakh" aria-invalid={!!errors.other_destination} {...register("other_destination")} />
                  </Field>
                ) : (
                  <div className="hidden lg:col-span-2 lg:block" />
                )}
                <Field label="Departure date *" error={errors.departure?.message}>
                  <input className={cn(inputClass, "px-3 sm:px-4")} type="date" min={today()} aria-invalid={!!errors.departure} {...register("departure")} />
                </Field>
                <Field label="Nights *" error={errors.nights?.message}>
                  <input className={inputClass} type="number" inputMode="numeric" min={1} max={60} placeholder="e.g. 6" aria-invalid={!!errors.nights} {...register("nights")} />
                </Field>
                <Field label="Adults *">
                  <Select {...register("adults")}>
                    {Array.from({ length: 15 }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Children">
                  <Select {...register("children")}>
                    {Array.from({ length: 16 }, (_, i) => i).map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Budget per person *" error={errors.budget?.message} className="col-span-2 sm:col-span-1">
                  <Select aria-invalid={!!errors.budget} {...register("budget")}>
                    <option value="">Choose a budget</option>
                    {BUDGETS.map((b) => (
                      <option key={b}>{b}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Hotel type *" error={errors.stay?.message} className="col-span-2 sm:col-span-1">
                  <Select aria-invalid={!!errors.stay} {...register("stay")}>
                    <option value="">Choose a hotel type</option>
                    {STAYS.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Vehicle preference" className="col-span-2">
                  <Select {...register("vehicle")}>
                    {VEHICLES.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </Select>
                </Field>
              </div>
            </fieldset>

            <fieldset>
              <legend className="mb-4 text-sm font-bold uppercase tracking-wider text-navy-900">3. Tell us more</legend>
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Special requirements" error={errors.requirements?.message}>
                  <textarea className={areaClass} maxLength={800} placeholder="Jain or pure veg food, senior citizens, wheelchair access, extra bed…" {...register("requirements")} />
                </Field>
                <Field label="Trip description" error={errors.description?.message}>
                  <textarea className={areaClass} maxLength={1000} placeholder="The places, experiences and pace you have in mind: houseboat stay, snow, temples, honeymoon…" {...register("description")} />
                </Field>
              </div>
            </fieldset>

            <div className="flex flex-col items-start gap-4 border-t border-sand-200 pt-6 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-ink-500">A travel expert usually replies within a few hours. We never share your details.</p>
              <button type="submit" disabled={isSubmitting} className={buttonClass("primary", "lg", "w-full sm:w-auto")}>
                {isSubmitting ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />} Send my trip request
              </button>
            </div>
          </m.form>
        )}
      </AnimatePresence>
    </div>
  );
}

/** A native select with our chevron, so it looks the same on every browser. */
function Select({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <div className="relative">
      <select {...props} className={cn(selectClass, className)} />
      <ChevronDown aria-hidden className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-500" />
    </div>
  );
}
