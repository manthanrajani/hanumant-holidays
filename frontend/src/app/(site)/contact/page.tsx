import { Clock, Mail, MapPin, Phone } from "lucide-react";
import type { Metadata } from "next";
import { EnquiryForm } from "@/components/forms/EnquiryForm";
import { PageHero } from "@/components/layout/PageHero";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/Reveal";
import { buttonClass } from "@/components/ui/button";
import { WhatsAppIcon } from "@/components/ui/icons";
import { IMG } from "@/lib/data/images";
import { whatsappLink } from "@/lib/utils";
import { getSiteSettings } from "@/lib/api";

export const metadata: Metadata = {
  title: "Contact Us – Office, Phone & WhatsApp",
  description: "Talk to a Hanumant Holidays travel expert. Call, WhatsApp or visit our office in Surat.",
  alternates: { canonical: "/contact" },
};

export default async function ContactPage() {
  const site = await getSiteSettings();
  return (
    <>
      <PageHero
        image={IMG.keralaCanal}
        crumbs={[{ label: "Home", href: "/" }, { label: "Contact" }]}
        title="Let's plan something"
        script="beautiful"
        subtitle="Call, WhatsApp, drop by our office or send us a message. A real travel expert will get back to you within 30 minutes."
      />

      <section className="container-x relative z-10 -mt-10 grid gap-8 pb-20 lg:grid-cols-[1fr_1.3fr]">
        <div className="space-y-4">
          <Stagger className="grid gap-4">
            {[
              { Icon: Phone, k: "Call us", v: site.phone, href: site.phoneHref },
              { Icon: Mail, k: "Email", v: site.email, href: `mailto:${site.email}` },
              { Icon: Clock, k: "Office hours", v: site.hours },
            ].map(({ Icon, k, v, href }) => (
              <StaggerItem key={k}>
                <div className="flex items-center gap-4 rounded-3xl bg-white p-5 shadow-soft ring-1 ring-navy-900/5">
                  <span className="grid size-12 place-items-center rounded-2xl bg-saffron-50 text-saffron-600">
                    <Icon className="size-5" />
                  </span>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-ink-500">{k}</p>
                    {href ? (
                      <a href={href} className="font-semibold text-navy-900 hover:text-saffron-600">
                        {v}
                      </a>
                    ) : (
                      <p className="font-semibold text-navy-900">{v}</p>
                    )}
                  </div>
                </div>
              </StaggerItem>
            ))}
          </Stagger>
          <Reveal>
            <a href={whatsappLink(undefined, site.whatsapp)} target="_blank" rel="noopener noreferrer" className={buttonClass("whatsapp", "lg", "w-full")}>
              <WhatsAppIcon className="size-5" /> Chat on WhatsApp
            </a>
          </Reveal>
        </div>

        <Reveal className="rounded-[2rem] bg-white p-6 shadow-lift ring-1 ring-navy-900/5 md:p-10">
          <h2 className="font-display text-3xl font-semibold text-navy-900">Send us a message</h2>
          <p className="mb-6 mt-2 text-ink-700">Tell us a little about your trip and we&apos;ll take it from there.</p>
          <EnquiryForm type="contact" submitLabel="Send message" />
        </Reveal>
      </section>

      <section className="section bg-white">
        <div className="container-x">
          <Reveal>
            <p className="eyebrow">Visit us</p>
            <h2 className="h-section mb-10 mt-3">{site.branches.length > 1 ? "Our branches" : "Our office"}</h2>
          </Reveal>
          <Stagger className="grid gap-5 md:grid-cols-3">
            {site.branches.map((b) => (
              <StaggerItem key={b.city}>
                <div className="h-full rounded-3xl bg-sand-50 p-7 ring-1 ring-sand-200">
                  <p className="font-display text-2xl font-semibold text-navy-900">{b.city}</p>
                  <p className="mt-3 flex gap-2 text-ink-700">
                    <MapPin className="mt-0.5 size-4 shrink-0 text-saffron-500" /> {b.address}
                  </p>
                  <a href={`tel:${b.phone.replace(/\s/g, "")}`} className="mt-2 flex items-center gap-2 font-semibold text-navy-900 hover:text-saffron-600">
                    <Phone className="size-4 text-saffron-500" /> {b.phone}
                  </a>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`Hanumant Holidays ${b.address}`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-5 inline-block text-sm font-semibold text-saffron-600 hover:underline"
                  >
                    Get directions →
                  </a>
                </div>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </section>
    </>
  );
}
