"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { Check, Copy, Loader2, Send } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { buttonClass } from "@/components/ui/button";
import { WhatsAppIcon } from "@/components/ui/icons";
import { enquirySchema, submitEnquiry, type EnquiryInput, type EnquiryPayload } from "@/lib/enquiry";
import { useUpcomingMonths } from "@/lib/hooks";
import { cn, whatsappLink } from "@/lib/utils";
import type { EnquiryPrefill } from "./EnquiryContext";
import { useSite } from "@/components/layout/SiteContext";

export const inputClass =
  "peer h-12 w-full rounded-xl border border-sand-200 bg-white px-4 text-[0.95rem] text-ink-900 outline-none transition placeholder:text-ink-500/70 focus:border-saffron-500 focus:ring-4 focus:ring-saffron-500/15 aria-[invalid=true]:border-red-400";

export function Field({ label, error, children, className }: { label: string; error?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 block text-sm font-medium text-ink-700">{label}</span>
      {children}
      {error && (
        <span role="alert" className="mt-1 block text-xs font-medium text-red-600">
          {error}
        </span>
      )}
    </label>
  );
}

export function EnquiryForm({
  prefill,
  type = "quick",
  compact,
  extra,
  submitLabel = "Get my free quote",
}: {
  prefill?: EnquiryPrefill;
  type?: EnquiryPayload["type"];
  compact?: boolean;
  extra?: Record<string, unknown>;
  submitLabel?: string;
}) {
  const site = useSite();
  const [result, setResult] = useState<string | null>(null);
  const months = useUpcomingMonths();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<EnquiryInput>({
    resolver: zodResolver(enquirySchema),
    defaultValues: {
      destination: prefill?.title ?? prefill?.destination ?? "",
      travel_month: prefill?.travel_month ?? "",
      travellers: prefill?.travellers ?? 2,
      message: prefill?.message ?? "",
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      const parsed = enquirySchema.parse(values);
      const res = await submitEnquiry({ ...parsed, type, package_slug: prefill?.package_slug, extra });
      setResult(res.reference_id);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong");
    }
  });

  return (
    <AnimatePresence mode="wait" initial={false}>
      {result ? (
        <m.div
          key="done"
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex flex-col items-center py-6 text-center"
        >
          <m.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 260, damping: 16, delay: 0.1 }}
            className="grid size-20 place-items-center rounded-full bg-teal-50"
          >
            <svg aria-hidden viewBox="0 0 52 52" className="size-12 text-teal-600" fill="none" stroke="currentColor" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round">
              <m.path d="M14 27l8 8 16-17" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.5, delay: 0.3 }} />
            </svg>
          </m.div>
          <h3 className="font-display mt-5 text-2xl text-navy-900">Thank you! We&apos;ve got it.</h3>
          <p className="mt-2 text-ink-700">Our travel expert will call you shortly. Your reference ID:</p>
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
            href={whatsappLink(`Hi Hanumant Holidays, my enquiry reference is ${result}.`, site.whatsapp)}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClass("whatsapp", "md", "mt-6")}
          >
            <WhatsAppIcon className="size-5" /> Continue on WhatsApp
          </a>
        </m.div>
      ) : (
        <m.form key="form" onSubmit={onSubmit} noValidate className="space-y-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <input type="text" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden {...register("website")} />
          <div className={cn("grid gap-4", !compact && "sm:grid-cols-2")}>
            <Field label="Full name *" error={errors.name?.message}>
              <input className={inputClass} placeholder="e.g. Priya Mehta" autoComplete="name" aria-invalid={!!errors.name} {...register("name")} />
            </Field>
            <Field label="Mobile number *" error={errors.phone?.message}>
              <div className="relative">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-medium text-ink-500">+91</span>
                <input
                  className={cn(inputClass, "pl-12")}
                  inputMode="tel"
                  autoComplete="tel-national"
                  placeholder="98765 43210"
                  aria-invalid={!!errors.phone}
                  {...register("phone")}
                />
              </div>
            </Field>
            <Field label="Email" error={errors.email?.message}>
              <input className={inputClass} type="email" autoComplete="email" placeholder="you@example.com" aria-invalid={!!errors.email} {...register("email")} />
            </Field>
            <Field label="Destination / package">
              <input className={inputClass} placeholder="Kashmir, Dubai, Char Dham…" {...register("destination")} />
            </Field>
            <Field label="Travel month">
              <select className={inputClass} {...register("travel_month")}>
                <option value="">Flexible</option>
                {months.map((mo) => (
                  <option key={mo.value} value={mo.value}>
                    {mo.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Travellers" error={errors.travellers?.message}>
              <input className={inputClass} type="number" min={1} max={60} {...register("travellers")} />
            </Field>
          </div>
          <Field label="Anything else? (optional)">
            <textarea
              rows={compact ? 3 : 4}
              className={cn(inputClass, "h-auto resize-none py-3")}
              placeholder="Budget, hotel preference, Jain food, senior citizens…"
              {...register("message")}
            />
          </Field>
          <button type="submit" disabled={isSubmitting} className={buttonClass("primary", "lg", "w-full")}>
            {isSubmitting ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />}
            {isSubmitting ? "Sending…" : submitLabel}
          </button>
          <p className="flex items-center justify-center gap-1.5 text-xs text-ink-500">
            <Check className="size-3.5 text-teal-600" /> No spam. Your details are safe with us.
          </p>
        </m.form>
      )}
    </AnimatePresence>
  );
}
