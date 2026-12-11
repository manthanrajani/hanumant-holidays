"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { EnquiryForm } from "./EnquiryForm";
import type { EnquiryPrefill } from "./EnquiryContext";
import { useSite } from "@/components/layout/SiteContext";

export default function EnquiryDrawer({
  open,
  onOpenChange,
  prefill,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  prefill?: EnquiryPrefill;
}) {
  const site = useSite();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[80] bg-navy-950/50 backdrop-blur-sm data-[state=open]:animate-[fadeIn_.25s_ease-out] data-[state=closed]:animate-[fadeOut_.2s_ease-in]" />
        <Dialog.Content
          data-lenis-prevent
          className="fixed inset-y-0 right-0 z-[90] flex w-full max-w-md flex-col overflow-y-auto bg-white shadow-2xl outline-none data-[state=open]:animate-[slideIn_.45s_cubic-bezier(.22,1,.36,1)] data-[state=closed]:animate-[slideOut_.25s_ease-in]"
        >
          <div className="relative bg-navy-900 px-6 pb-8 pt-7 text-white">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_85%_10%,rgb(242_140_40/0.35),transparent_55%)]" />
            <Dialog.Close
              className="absolute right-4 top-4 grid size-9 place-items-center rounded-full bg-white/10 transition hover:bg-white/20"
              aria-label="Close"
            >
              <X className="size-4" />
            </Dialog.Close>
            <p className="relative text-xs font-semibold uppercase tracking-[0.18em] text-saffron-400">Quick enquiry</p>
            <Dialog.Title className="font-display relative mt-2 text-2xl leading-tight">
              {prefill?.title ? `Enquire about ${prefill.title}` : "Plan your next holiday with us"}
            </Dialog.Title>
            <Dialog.Description className="relative mt-2 text-sm text-white/70">
              A travel expert will call you back within 30 minutes ({site.hours}).
            </Dialog.Description>
          </div>
          <div className="flex-1 p-6">
            <EnquiryForm
              key={prefill?.package_slug ?? prefill?.destination ?? "general"}
              prefill={prefill}
              type={prefill?.package_slug ? "package" : "quick"}
              compact
            />
          </div>
        </Dialog.Content>
      </Dialog.Portal>
      <style>{`
        @keyframes fadeIn{from{opacity:0}to{opacity:1}}
        @keyframes fadeOut{from{opacity:1}to{opacity:0}}
        @keyframes slideIn{from{transform:translateX(100%)}to{transform:translateX(0)}}
        @keyframes slideOut{from{transform:translateX(0)}to{transform:translateX(100%)}}
      `}</style>
    </Dialog.Root>
  );
}
