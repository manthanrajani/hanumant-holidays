import { Mail, MapPin, Phone } from "lucide-react";
import {
  FacebookIcon as Facebook,
  InstagramIcon as Instagram,
  YoutubeIcon as Youtube,
} from "@/components/ui/icons";
import Link from "next/link";
import { footerNav } from "@/lib/nav";
import { Logo } from "./Logo";
import { NewsletterForm } from "./NewsletterForm";
import { getSiteSettings } from "@/lib/api";

export async function Footer() {
  const site = await getSiteSettings();
  return (
    <footer className="relative overflow-hidden bg-navy-950 text-white/75">
      <div className="pointer-events-none absolute -left-40 -top-40 size-[520px] rounded-full bg-saffron-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-48 right-0 size-[520px] rounded-full bg-teal-600/15 blur-3xl" />

      {/* newsletter band */}
      <div className="relative border-b border-white/10">
        <div className="container-x flex flex-col gap-6 py-12 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="font-display text-3xl text-white">
              Get secret deals{" "}
              <span className="font-script text-4xl text-saffron-400">
                first
              </span>
            </p>
            <p className="mt-2 text-white/60">
              Early-bird offers, new group departures and travel tips. One email
              a month.
            </p>
          </div>
          <NewsletterForm />
        </div>
      </div>

      <div className="container-x relative grid gap-12 py-16 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <Logo light />
          <p className="mt-5 max-w-sm leading-relaxed text-white/60">
            Journeys made with devotion. Domestic and international holidays,
            group tours and yatras, planned by people who care about every
            detail.
          </p>
          <ul className="mt-6 space-y-3 text-sm">
            <li className="flex gap-3">
              <MapPin className="mt-0.5 size-4 shrink-0 text-saffron-400" />{" "}
              {site.address}
            </li>
            <li>
              <a href={site.phoneHref} className="flex gap-3 hover:text-white">
                <Phone className="size-4 text-saffron-400" /> {site.phone}
              </a>
            </li>
            <li>
              <a
                href={`mailto:${site.email}`}
                className="flex gap-3 hover:text-white"
              >
                <Mail className="size-4 text-saffron-400" /> {site.email}
              </a>
            </li>
          </ul>
          <div className="mt-6 flex gap-3">
            {[
              {
                href: site.socials.instagram,
                Icon: Instagram,
                label: "Instagram",
              },
              {
                href: site.socials.facebook,
                Icon: Facebook,
                label: "Facebook",
              },
              { href: site.socials.youtube, Icon: Youtube, label: "YouTube" },
            ]
              .filter(({ href }) => href)
              .map(({ href, Icon, label }) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={label}
                  className="grid size-10 place-items-center rounded-full bg-white/5 ring-1 ring-white/10 transition hover:-translate-y-0.5 hover:bg-saffron-500 hover:text-white"
                >
                  <Icon className="size-4" />
                </a>
              ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-10 sm:grid-cols-4 lg:col-span-8">
          {Object.entries(footerNav).map(([heading, links]) => (
            <div key={heading}>
              <p className="text-sm font-semibold uppercase tracking-[0.16em] text-white">
                {heading}
              </p>
              <ul className="mt-5 space-y-3 text-[0.95rem]">
                {links.map((l) => (
                  <li key={l.label}>
                    <Link
                      href={l.href}
                      className="transition hover:text-saffron-400"
                    >
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      <div className="relative border-t border-white/10">
        <div className="container-x flex flex-col gap-3 py-6 text-xs text-white/50 md:flex-row md:items-center md:justify-between">
          <p>
            © 2026 Hanumant Holidays. All rights reserved. · GSTIN:
            24XXXXX0000X1Z5
          </p>
          <p className="font-script text-lg text-saffron-400/80">
            {site.tagline}
          </p>
        </div>
      </div>
    </footer>
  );
}
