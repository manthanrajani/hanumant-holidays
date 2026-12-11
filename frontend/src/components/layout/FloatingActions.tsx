"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { ArrowUp, MessageSquareText } from "lucide-react";
import { useEnquiry } from "@/components/forms/EnquiryContext";
import { WhatsAppIcon } from "@/components/ui/icons";
import { useScrolled } from "@/lib/hooks";
import { whatsappLink } from "@/lib/utils";
import { useSite } from "@/components/layout/SiteContext";

export function FloatingActions() {
  const site = useSite();
  const show = useScrolled(500);
  const { open } = useEnquiry();

  return (
    <>
      {/* Quick enquiry side tab (desktop) */}
      <button
        type="button"
        onClick={() => open()}
        className="fixed right-0 top-1/2 z-30 hidden -translate-y-1/2 rotate-180 items-center gap-2 rounded-r-xl bg-navy-900 px-2.5 py-4 text-sm font-semibold tracking-wide text-white shadow-lift transition hover:bg-saffron-600 hover:pl-3.5 [writing-mode:vertical-rl] lg:flex"
      >
        <MessageSquareText className="size-4 rotate-90" /> Quick enquiry
      </button>

      <div className="fab-stack fixed bottom-5 right-5 z-30 flex flex-col items-end gap-3 transition-[bottom]">
        <AnimatePresence>
          {show && (
            <m.button
              key="top"
              type="button"
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.6 }}
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              aria-label="Back to top"
              className="grid size-11 place-items-center rounded-full bg-white text-navy-900 shadow-lift ring-1 ring-black/5 transition hover:bg-sand-100"
            >
              <ArrowUp className="size-5" />
            </m.button>
          )}
        </AnimatePresence>
        <a
          href={whatsappLink(undefined, site.whatsapp)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat on WhatsApp"
          className="group relative grid size-14 place-items-center rounded-full bg-[#25D366] text-white shadow-[0_10px_30px_-6px_rgb(37_211_102/0.7)] transition hover:scale-105"
        >
          <span className="absolute inset-0 animate-ping rounded-full bg-[#25D366] opacity-30 [animation-duration:2.5s]" />
          <WhatsAppIcon className="relative size-7" />
          <span className="pointer-events-none absolute right-full mr-3 hidden whitespace-nowrap rounded-full bg-white px-3 py-1.5 text-sm font-semibold text-navy-900 opacity-0 shadow-soft transition group-hover:opacity-100 md:block">
            Chat with an expert
          </span>
        </a>
      </div>
    </>
  );
}
