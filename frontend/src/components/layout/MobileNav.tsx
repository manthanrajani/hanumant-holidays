"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { ArrowRight, Heart, Phone, X } from "lucide-react";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { WhatsAppIcon } from "@/components/ui/icons";
import { mainNav } from "@/lib/nav";
import { whatsappLink } from "@/lib/utils";
import { useSite } from "@/components/layout/SiteContext";

const extra = [
  { label: "All tours", href: "/tours" },
  { label: "Destinations", href: "/destinations" },
  { label: "About us", href: "/about" },
  { label: "Contact", href: "/contact" },
];

export function MobileNav({ open, onClose, onEnquire }: { open: boolean; onClose: () => void; onEnquire: () => void }) {
  const site = useSite();
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Content
          data-lenis-prevent
          className="fixed inset-0 z-[70] flex flex-col overflow-y-auto bg-navy-950 text-white outline-none data-[state=open]:animate-[mnIn_.4s_cubic-bezier(.22,1,.36,1)]"
        >
          <div className="flex h-[76px] items-center justify-between px-5">
            <Dialog.Title className="font-display text-lg uppercase tracking-[0.1em]">Menu</Dialog.Title>
            <Dialog.Description className="sr-only">Site navigation</Dialog.Description>
            <Dialog.Close className="grid size-11 place-items-center rounded-full bg-white/10" aria-label="Close menu">
              <X className="size-5" />
            </Dialog.Close>
          </div>
          <nav className="flex-1 px-5 pb-6">
            <ul className="divide-y divide-white/10 border-y border-white/10">
              {[...mainNav, ...extra].map((item, i) => (
                <li key={item.label} style={{ animationDelay: `${60 + i * 35}ms` }} className="animate-[mnItem_.5s_cubic-bezier(.22,1,.36,1)_both]">
                  <Link href={item.href} onClick={onClose} className="flex items-center justify-between py-4 text-xl font-display">
                    {item.label}
                    <ArrowRight className="size-5 text-saffron-400" />
                  </Link>
                </li>
              ))}
            </ul>
            <Link href="/wishlist" onClick={onClose} className="mt-6 flex items-center gap-2 text-white/80">
              <Heart className="size-4" /> My wishlist
            </Link>
          </nav>
          <div className="sticky bottom-0 grid grid-cols-3 gap-2 border-t border-white/10 bg-navy-950 p-4">
            <a href={site.phoneHref} className={buttonClass("white", "md", "px-2")}>
              <Phone className="size-4" /> Call
            </a>
            <a href={whatsappLink(undefined, site.whatsapp)} target="_blank" rel="noopener noreferrer" className={buttonClass("whatsapp", "md", "px-2")}>
              <WhatsAppIcon className="size-4" /> Chat
            </a>
            <button
              type="button"
              onClick={() => {
                onClose();
                onEnquire();
              }}
              className={buttonClass("primary", "md", "px-2")}
            >
              Enquire
            </button>
          </div>
          <style>{`
            @keyframes mnIn{from{opacity:0;transform:translateY(-12px)}to{opacity:1;transform:none}}
            @keyframes mnItem{from{opacity:0;transform:translateX(-16px)}to{opacity:1;transform:none}}
          `}</style>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
