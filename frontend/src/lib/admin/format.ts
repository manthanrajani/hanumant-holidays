import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { toast } from "sonner";
import { ApiError } from "./client";

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const num = new Intl.NumberFormat("en-IN");
const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const dayShort = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const stamp = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});

export const rupees = (n: number | null | undefined) => (n == null ? "–" : inr.format(n));
export const count = (n: number | null | undefined) => (n == null ? "–" : num.format(n));

/** Dates from the API are either `YYYY-MM-DD` or ISO timestamps. */
function parse(value: string) {
  return new Date(value.length === 10 ? `${value}T00:00:00+05:30` : value);
}
export const fmtDate = (v: string | null | undefined, short = false) => (v ? (short ? dayShort : day).format(parse(v)) : "–");
export const fmtStamp = (v: string | null | undefined) => (v ? stamp.format(parse(v)) : "–");

export function timeAgo(v: string) {
  const s = Math.round((Date.now() - parse(v).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d ago`;
  return fmtDate(v);
}

export const label = (v: string) => (v === "india" ? "Domestic" : v.replaceAll("_", " ").replace(/^\w/, (c) => c.toUpperCase()));

/** Today in India as `YYYY-MM-DD`. */
export function todayIST() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

/** ISO timestamp → value for `<input type="datetime-local">` in IST, and back. */
export function toLocalInput(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() + 5.5 * 3600 * 1000);
  return d.toISOString().slice(0, 16);
}
export function fromLocalInput(v: string) {
  return v ? new Date(`${v}:00+05:30`).toISOString() : null;
}

/**
 * Show an API error: field messages go next to the inputs, anything else becomes a toast.
 * Returns the form-level message (e.g. a cross-field rule like "Days and nights should differ by at most 1").
 */
export function showError<T extends FieldValues>(err: unknown, setError?: UseFormSetError<T>): string {
  if (!(err instanceof ApiError)) {
    const msg = "Something went wrong. Check your connection and try again.";
    toast.error(msg);
    return msg;
  }
  if (err.status === 401) return err.message;
  const { request, ...fields } = err.fields;
  const keys = Object.keys(fields);
  if (setError) for (const k of keys) setError(k as Path<T>, { type: "server", message: fields[k] });
  const msg = request ?? (keys.length ? `${err.message}: ${keys.length} field${keys.length > 1 ? "s" : ""} need attention` : err.message);
  toast.error(msg);
  return msg;
}
