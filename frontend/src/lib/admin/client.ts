import type { Page, Upload } from "./types";

/** Error from the API: `{detail, code, fields?}`. `fields` is keyed by dotted path, e.g. `itinerary.0.title`. */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

type Options = Omit<RequestInit, "body"> & { json?: unknown; body?: BodyInit; signal?: AbortSignal };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function toLogin() {
  const next = window.location.pathname + window.location.search;
  // A full page load on purpose: the session is gone, so drop every cached query with it.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(`/admin/login?next=${encodeURIComponent(next)}`);
}

/** Low-level call to a same-origin admin route (`/api/admin/...`). */
async function request(url: string, opts: Options = {}, retried = false): Promise<Response> {
  const { json, headers, ...rest } = opts;
  const res = await fetch(url, {
    ...rest,
    headers: {
      "x-hh-admin": "1",
      ...(json !== undefined ? { "content-type": "application/json" } : {}),
      ...headers,
    },
    body: json !== undefined ? JSON.stringify(json) : opts.body,
    cache: "no-store",
  });
  if (res.ok) return res;

  const body = (await res.json().catch(() => ({}))) as { detail?: string; code?: string; fields?: Record<string, string> };
  if (res.status === 401) {
    // Another request refreshed the session a moment ago; its new cookies are already in place.
    if (body.code === "REFRESH_RACE" && !retried) {
      await wait(250);
      return request(url, opts, true);
    }
    if (!url.endsWith("/session")) toLogin();
  }
  throw new ApiError(res.status, body.code ?? "ERROR", body.detail ?? `Request failed (${res.status})`, body.fields ?? {});
}

/** Call FastAPI's /api/v1/admin/<path> through the session proxy. */
export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  const res = await request(`/api/admin/${path.replace(/^\//, "")}`, opts);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const session = {
  me: async <T>() => (await (await request("/api/admin/session")).json()) as T,
  login: async <T>(email: string, password: string) =>
    (await (await request("/api/admin/session", { method: "POST", json: { email, password } })).json()) as T,
  logout: () => request("/api/admin/session", { method: "DELETE" }),
  changePassword: (current_password: string, new_password: string) =>
    request("/api/admin/password", { method: "POST", json: { current_password, new_password } }),
};

/** Upload one image; FastAPI validates it and re-encodes to WebP. */
export function uploadImage(file: File) {
  const form = new FormData();
  form.append("file", file);
  return api<Upload>("uploads", { method: "POST", body: form });
}

/** Download a file (CSV export, manifest) with the session, then hand it to the browser. */
export async function download(path: string, fallbackName: string) {
  const res = await request(`/api/admin/${path.replace(/^\//, "")}`);
  const blob = await res.blob();
  const disposition = res.headers.get("content-disposition") ?? "";
  const name = /filename="?([^";]+)"?/.exec(disposition)?.[1] ?? fallbackName;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Fetch a file (e.g. a PDF bill) with the session, as a Blob. */
export async function fetchBlob(path: string): Promise<Blob> {
  return (await request(`/api/admin/${path.replace(/^\//, "")}`)).blob();
}

/** Fetch every page of a list (pickers need all destinations/themes, not just the first 50). */
export async function fetchAll<T>(path: string): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; page <= 20; page++) {
    const sep = path.includes("?") ? "&" : "?";
    const res = await api<Page<T>>(`${path}${sep}page=${page}&page_size=50`);
    items.push(...res.items);
    if (page >= res.pages) break;
  }
  return items;
}

/** Build a query string from defined, non-empty values. */
export function qs(params: Record<string, string | number | boolean | null | undefined>) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "") continue;
    sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}
