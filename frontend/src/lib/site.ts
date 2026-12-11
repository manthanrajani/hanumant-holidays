/**
 * Site-wide settings. The live values come from `GET /api/v1/settings/public` (Admin → Site settings):
 * read them with `getSiteSettings()` in server components and `useSite()` in client components.
 * These defaults fill any field left blank there, and are used when no API is configured.
 */
export type SiteSettings = {
  name: string;
  tagline: string;
  url: string;
  phone: string;
  phoneHref: string;
  whatsapp: string;
  email: string;
  address: string;
  hours: string;
  socials: Record<string, string>;
  stats: { value: number; suffix: string; label: string }[];
  googleRating: number;
  googleReviews: number;
  branches: { city: string; address: string; phone: string }[];
  accreditations: string[];
};

export const defaultSite: SiteSettings = {
  name: "Hanumant Holidays",
  tagline: "Explore • Experience • Memories",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  phone: "+91 98765 43210",
  phoneHref: "tel:+919876543210",
  whatsapp: process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "919876543210",
  email: "hello@hanumantholidays.com",
  address: "Office No. 12, Shree Complex, Ring Road, Surat, Gujarat 395002",
  hours: "Mon – Sat · 10:00 AM – 7:30 PM",
  socials: {
    instagram: "https://instagram.com/",
    facebook: "https://facebook.com/",
    youtube: "https://youtube.com/",
  },
  stats: [
    { value: 25000, suffix: "+", label: "Happy travellers" },
    { value: 12, suffix: "+", label: "Years of trust" },
    { value: 120, suffix: "+", label: "Destinations" },
    { value: 1800, suffix: "+", label: "Tours completed" },
  ],
  googleRating: 4.9,
  googleReviews: 1240,
  branches: [
    { city: "Surat", address: "Office No. 12, Shree Complex, Ring Road, Surat 395002", phone: "+91 98765 43210" },
    { city: "Ahmedabad", address: "3rd Floor, Shivalik Plaza, Ambawadi, Ahmedabad 380015", phone: "+91 98765 43211" },
    { city: "Mumbai", address: "201, Krishna Arcade, Vile Parle (E), Mumbai 400057", phone: "+91 98765 43212" },
  ],
  accreditations: ["IATA", "TAFI", "Ministry of Tourism", "Gujarat Tourism", "OTOAI", "ADTOI"],
};

/** Static values only (name, canonical URL). For contact details use getSiteSettings() / useSite(). */
export const site = defaultSite;
