import { Phone } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Reveal } from "@/components/motion/Reveal";
import { buttonClass } from "@/components/ui/button";
import { WhatsAppIcon } from "@/components/ui/icons";
import { IMG } from "@/lib/data/images";
import { unsplash, whatsappLink } from "@/lib/utils";
import { getSiteSettings } from "@/lib/api";

export async function CtaBand() {
  const site = await getSiteSettings();
  return (
    <section className="container-x pb-20 md:pb-28">
      <Reveal className="relative isolate overflow-hidden rounded-[2rem] bg-navy-900 px-6 py-14 text-center md:px-16 md:py-20">
        <Image src={unsplash(IMG.alpineLake, 1600)} alt="" fill sizes="(min-width: 1280px) 1200px, 100vw" className="-z-10 object-cover opacity-35" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-navy-950/90 via-navy-900/70 to-navy-950/90" />
        <p className="eyebrow justify-center text-saffron-400">Custom holidays</p>
        <h2 className="mx-auto mt-4 max-w-3xl text-[clamp(2rem,1.4rem+2.6vw,3.4rem)] font-semibold leading-tight text-white">
          Can&apos;t find the perfect trip? <span className="font-script text-[1.2em] font-normal text-saffron-400">Let&apos;s design it.</span>
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-lg text-white/75">
          Tell us where, when and how you like to travel, and a Hanumant expert will build your itinerary within hours, free.
        </p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <Link href="/customised-tour" className={buttonClass("primary", "lg")}>
            Design my customized tour
          </Link>
          <a href={whatsappLink(undefined, site.whatsapp)} target="_blank" rel="noopener noreferrer" className={buttonClass("whatsapp", "lg")}>
            <WhatsAppIcon className="size-5" /> WhatsApp us
          </a>
          <a href={site.phoneHref} className={buttonClass("white", "lg", "bg-white/10 text-white ring-1 ring-white/25 hover:bg-white hover:text-navy-900")}>
            <Phone className="size-5" /> {site.phone}
          </a>
        </div>
      </Reveal>
    </section>
  );
}
