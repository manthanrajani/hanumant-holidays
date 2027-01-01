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
  phone: "+91 90545 49065",
  phoneHref: "tel:+919054549065",
  whatsapp: process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "919054549069",
  email: "info@hanumantholidays.in",
  address: "1064, Silver Business Point, Opp. Royal Square, Nr. VIP Circle, Utran, Surat, Gujarat",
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
    { city: "Surat", address: "1064, Silver Business Point, Opp. Royal Square, Nr. VIP Circle, Utran, Surat", phone: "+91 90545 49069" },
  ],
  accreditations: ["IATA", "TAFI", "Ministry of Tourism", "Gujarat Tourism", "OTOAI", "ADTOI"],
};

/** Static values only (name, canonical URL). For contact details use getSiteSettings() / useSite(). */
export const site = defaultSite;
