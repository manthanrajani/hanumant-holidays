"use client";

import { WhatsAppIcon } from "@/components/ui/icons";
import { whatsappLink } from "@/lib/utils";
import { useSite } from "@/components/layout/SiteContext";

export function CardWhatsApp({ title }: { title: string }) {
  const site = useSite();
  return (
    <a
      href={whatsappLink(`Hi Hanumant Holidays, I'm interested in "${title}". Please share details.`, site.whatsapp)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Ask about ${title} on WhatsApp`}
      className="relative z-10 grid size-11 shrink-0 place-items-center rounded-full bg-[#25D366]/10 text-[#128C4A] transition hover:bg-[#25D366] hover:text-white"
    >
      <WhatsAppIcon className="size-5" />
    </a>
  );
}
