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

export function discountPercent(price: number, original?: number) {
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

/** Pre-filled WhatsApp click-to-chat link */
export function whatsappLink(message = "Hi Hanumant Holidays, I'm interested in a holiday package.") {
  return `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(message)}`;
}

/** Unsplash source URL. Width/format are set per-request by the image loader. */
export function unsplash(id: string, _w?: number, q = 75) {
  return `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&q=${q}`;
}
