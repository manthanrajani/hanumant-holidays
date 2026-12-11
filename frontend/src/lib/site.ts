/**
 * Site-wide settings. These will come from `GET /api/v1/settings/public`
 * once the FastAPI backend is live. Replace the placeholder contact details.
 */
export const site = {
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
} as const;
