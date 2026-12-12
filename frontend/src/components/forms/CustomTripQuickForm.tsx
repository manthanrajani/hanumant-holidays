"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarDays, Check, Loader2, MapPin, Phone, Send, User, Users } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { useSite } from "@/components/layout/SiteContext";
import { buttonClass } from "@/components/ui/button";
import { WhatsAppIcon } from "@/components/ui/icons";
import { enquirySchema, submitEnquiry, type EnquiryInput } from "@/lib/enquiry";
import { useUpcomingMonths } from "@/lib/hooks";
import { cn, whatsappLink } from "@/lib/utils";

const box = "rounded-2xl bg-sand-50 md:rounded-none md:bg-transparent";
const labelCls = "flex items-center gap-1.5 px-4 pt-3 text-[11px] font-bold uppercase tracking-wider text-ink-700";
const inputCls =
  "h-11 w-full bg-transparent px-4 pb-2 text-base font-semibold text-navy-900 outline-none placeholder:font-normal placeholder:text-ink-500/70";

/**
 * The home page's "Customized tour" tab: a short form that sends a custom-trip request (type "custom"),
 * which lands on the admin's Custom trips page. The full 6-step planner lives at /customised-tour.
 */
export function CustomTripQuickForm({ destinations }: { destinations: string[] }) {
  const site = useSite();
  const months = useUpcomingMonths();
  const listId = useId();
  const [ref, setRef] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<EnquiryInput>({
    resolver: zodResolver(enquirySchema),
    defaultValues: { destination: "", travel_month: "", travellers: 2 },
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      const v = enquirySchema.parse(values);
      const res = await submitEnquiry({
        ...v,
        type: "custom",
        message: "Customized tour request from the home page.",
        extra: { form: "home-custom-tab" },
      });
      setRef(res.reference_id);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong");
    }
  });

  if (ref)
    return (
      <div className="flex flex-col items-center gap-4 rounded-2xl bg-teal-50/60 px-5 py-6 text-center md:flex-row md:text-left">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-teal-600 text-white">
          <Check className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-xl text-navy-900">Thank you! Your custom trip request is in.</p>
          <p className="mt-1 text-sm text-ink-700">
            A travel expert will call you with a tailored plan. Your reference: <span className="font-mono font-bold text-navy-900">{ref}</span>
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <a
            href={whatsappLink(`Hi Hanumant Holidays, my customized tour reference is ${ref}.`, site.whatsapp)}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClass("whatsapp", "md")}
          >
            <WhatsAppIcon className="size-5" /> WhatsApp us
          </a>
          <Link href="/customised-tour" className={buttonClass("outline", "md")}>
            Add more details
          </Link>
        </div>
      </div>
    );

  const err = errors.name?.message ?? errors.phone?.message;
  return (
    <form onSubmit={onSubmit} noValidate>
      <input type="text" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden {...register("website")} />
      <div className="grid gap-2 md:grid-cols-[1.6fr_1fr_0.8fr] md:gap-0 md:rounded-t-2xl md:bg-sand-50 md:p-2 md:pb-0">
        <div className={box}>
          <label htmlFor={`${listId}-d`} className={labelCls}>
            <MapPin className="size-3.5 text-saffron-500" /> Where do you want to go?
          </label>
          <input id={`${listId}-d`} list={listId} autoComplete="off" placeholder="Kashmir, Bali, or a mix…" className={inputCls} {...register("destination")} />
          <datalist id={listId}>
            {destinations.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
        </div>
        <div className={cn(box, "md:border-l md:border-sand-200")}>
          <label htmlFor={`${listId}-m`} className={labelCls}>
            <CalendarDays className="size-3.5 text-saffron-500" /> When?
          </label>
          <select id={`${listId}-m`} className={cn(inputCls, "cursor-pointer appearance-none")} {...register("travel_month")}>
            <option value="">Flexible</option>
            {months.map((mo) => (
              <option key={mo.value} value={mo.value}>
                {mo.label}
              </option>
            ))}
          </select>
        </div>
        <div className={cn(box, "md:border-l md:border-sand-200")}>
          <label htmlFor={`${listId}-t`} className={labelCls}>
            <Users className="size-3.5 text-saffron-500" /> Travellers
          </label>
          <select id={`${listId}-t`} className={cn(inputCls, "cursor-pointer appearance-none")} {...register("travellers")}>
            {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? "person" : "people"}
              </option>
            ))}
            <option value={30}>20+ (group)</option>
          </select>
        </div>
      </div>
      <div className="mt-2 grid gap-2 md:mt-0 md:grid-cols-[1fr_1fr_auto] md:gap-0 md:rounded-b-2xl md:border-t md:border-sand-200 md:bg-sand-50 md:p-2 md:pt-0">
        <div className={box}>
          <label htmlFor={`${listId}-n`} className={labelCls}>
            <User className="size-3.5 text-saffron-500" /> Your name
          </label>
          <input id={`${listId}-n`} autoComplete="name" placeholder="Full name" aria-invalid={!!errors.name} className={inputCls} {...register("name")} />
        </div>
        <div className={cn(box, "md:border-l md:border-sand-200")}>
          <label htmlFor={`${listId}-p`} className={labelCls}>
            <Phone className="size-3.5 text-saffron-500" /> Mobile
          </label>
          <input
            id={`${listId}-p`}
            inputMode="tel"
            autoComplete="tel-national"
            placeholder="98765 43210"
            aria-invalid={!!errors.phone}
            className={inputCls}
            {...register("phone")}
          />
        </div>
        <button type="submit" disabled={isSubmitting} className={buttonClass("primary", "lg", "min-h-14 rounded-2xl md:mt-2 md:ml-2")}>
          {isSubmitting ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />} Get my custom plan
        </button>
      </div>
      <p className={cn("px-2 pt-2 text-xs", err ? "font-medium text-red-600" : "text-ink-500")} role={err ? "alert" : undefined}>
        {err ?? (
          <>
            Free, no obligation. An expert designs your itinerary and calls you back.{" "}
            <Link href="/customised-tour" className="font-semibold text-saffron-600 hover:underline">
              Use the detailed planner
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
