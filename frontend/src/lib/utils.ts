import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { site } from "./site";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** ₹1,10,000 style Indian grouping */
export function formatINR(amount: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDuration(days: number, nights: number) {
  return `${days}D / ${nights}N`;
}

export function discountPercent(price: number, original?: number | null) {
  if (!original || original <= price) return 0;
  return Math.round(((original - price) / original) * 100);
}

export function emiFrom(price: number, months = 12) {
  return Math.ceil(price / months / 10) * 10;
}

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const shortFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const monthFmt = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

export function formatDate(iso: string, short = false) {
  return (short ? shortFmt : dateFmt).format(new Date(iso + "T00:00:00+05:30"));
}

export function formatMonth(yyyyMm: string) {
  return monthFmt.format(new Date(yyyyMm + "-01T00:00:00+05:30"));
}

/** Pre-filled WhatsApp click-to-chat link. Pass the number from getSiteSettings()/useSite(). */
export function whatsappLink(message = "Hi Hanumant Holidays, I'm interested in a holiday package.", number: string = site.whatsapp) {
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

/**
 * Image source for next/image. Accepts a full URL (what the API returns, including admin uploads),
 * a bare Unsplash photo id (the bundled sample data), or nothing (falls back to the logo).
 * Width/format are set per request by the image loader.
 */
export function unsplash(idOrUrl: string | null | undefined, _w?: number, q = 75) {
  if (!idOrUrl) return "/brand/logo-640.webp";
  if (/^(https?:)?\/\//.test(idOrUrl) || idOrUrl.startsWith("/")) return idOrUrl;
  return `https://images.unsplash.com/photo-${idOrUrl}?auto=format&fit=crop&q=${q}`;
}
