/**
 * Backend-for-frontend helpers for the admin panel (server only).
 *
 * The browser never sees a token. FastAPI's access and refresh tokens live in httpOnly cookies on the
 * site's own domain, and route handlers under /api/admin forward each call with an Authorization header.
 * This keeps working when the site (e.g. Vercel) and the API (e.g. Render) are on different domains,
 * where third-party cookies would be blocked.
 */
import { NextResponse, type NextRequest } from "next/server";

export const ACCESS_COOKIE = "hh_at";
export const REFRESH_COOKIE = "hh_rt";

const API_ORIGIN = (
  process.env.API_URL ||
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/api\/v1\/?$/, "") ||
  "http://localhost:8000"
).replace(/\/$/, "");

export function apiUrl(path: string) {
  return `${API_ORIGIN}/api/v1/${path.replace(/^\//, "")}`;
}

export type Tokens = {
  access_token: string;
  expires_in: number;
  refresh_token: string;
  refresh_expires_in: number;
};

type ErrorBody = { detail: string; code: string; fields?: Record<string, string> };

const secure = process.env.NODE_ENV === "production";

export function setTokens(res: NextResponse, t: Tokens) {
  const base = { httpOnly: true, secure, sameSite: "lax" as const, path: "/" };
  // Expire the access cookie a little early so we refresh before FastAPI starts rejecting it.
  res.cookies.set(ACCESS_COOKIE, t.access_token, { ...base, maxAge: Math.max(t.expires_in - 30, 30) });
  res.cookies.set(REFRESH_COOKIE, t.refresh_token, { ...base, maxAge: t.refresh_expires_in });
}

export function clearTokens(res: NextResponse) {
  for (const name of [ACCESS_COOKIE, REFRESH_COOKIE]) res.cookies.set(name, "", { path: "/", maxAge: 0 });
}

/** Headers worth passing to FastAPI: the real client IP (rate limits, audit log) and user agent (sessions). */
export function forwardedHeaders(req: NextRequest): Record<string, string> {
  const h: Record<string, string> = { accept: "application/json" };
  const ua = req.headers.get("user-agent");
  if (ua) h["user-agent"] = ua;
  const ip = req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip");
  if (ip) h["x-forwarded-for"] = ip;
  return h;
}

export function errorJson(status: number, detail: string, code: string) {
  return NextResponse.json({ detail, code } satisfies ErrorBody, {
    status,
    headers: { "cache-control": "no-store" },
  });
}

/**
 * Mutations must come from our own pages: same Origin, plus a custom header that a cross-site
 * form or image tag cannot send. Together with SameSite=Lax cookies this blocks CSRF.
 */
export function isTrustedMutation(req: NextRequest) {
  if (req.method === "GET" || req.method === "HEAD") return true;
  if (req.headers.get("x-hh-admin") !== "1") return false;
  const origin = req.headers.get("origin");
  return !origin || origin === req.nextUrl.origin;
}

type RefreshResult = { ok: true; tokens: Tokens } | { ok: false; status: number; body: ErrorBody };

// Parallel requests that all find an expired access token share one refresh call. FastAPI treats a
// reused refresh token as theft, so without this a busy page could sign itself out.
const inflight = new Map<string, Promise<RefreshResult>>();

export function refreshTokens(refreshToken: string, req: NextRequest): Promise<RefreshResult> {
  let pending = inflight.get(refreshToken);
  if (!pending) {
    pending = (async (): Promise<RefreshResult> => {
      try {
        const res = await fetch(apiUrl("auth/refresh"), {
          method: "POST",
          headers: { ...forwardedHeaders(req), "content-type": "application/json" },
          body: JSON.stringify({ refresh_token: refreshToken }),
          cache: "no-store",
        });
        if (res.ok) return { ok: true, tokens: (await res.json()) as Tokens };
        const body = (await res.json().catch(() => null)) as ErrorBody | null;
        return { ok: false, status: res.status, body: body ?? { detail: "Session expired", code: "UNAUTHORIZED" } };
      } catch {
        return { ok: false, status: 503, body: { detail: "The server is unreachable. Try again.", code: "UPSTREAM_DOWN" } };
      }
    })();
    inflight.set(refreshToken, pending);
    void pending.finally(() => setTimeout(() => inflight.delete(refreshToken), 10_000));
  }
  return pending;
}

const PASS_HEADERS = ["content-type", "content-disposition", "retry-after", "x-request-id"];

/**
 * Call FastAPI as the signed-in user. Refreshes the access token when it has expired (or FastAPI
 * rejects it) and retries once, then mirrors FastAPI's response back to the browser.
 */
export async function withSession(
  req: NextRequest,
  call: (accessToken: string) => Promise<Response>,
): Promise<NextResponse> {
  const refreshToken = req.cookies.get(REFRESH_COOKIE)?.value;
  let accessToken = req.cookies.get(ACCESS_COOKIE)?.value;
  let fresh: Tokens | undefined;

  const failed = (r: Extract<RefreshResult, { ok: false }>) => {
    const res = NextResponse.json(r.body, { status: r.status === 503 ? 503 : 401 });
    // A lost refresh race is retryable: the winning request already set new cookies.
    if (r.body.code !== "REFRESH_RACE" && r.status !== 503) clearTokens(res);
    return res;
  };

  if (!accessToken && refreshToken) {
    const r = await refreshTokens(refreshToken, req);
    if (!r.ok) return failed(r);
    fresh = r.tokens;
    accessToken = fresh.access_token;
  }
  if (!accessToken) {
    const res = errorJson(401, "Please sign in", "NOT_AUTHENTICATED");
    clearTokens(res);
    return res;
  }

  let upstream: Response;
  try {
    upstream = await call(accessToken);
    if (upstream.status === 401 && refreshToken && !fresh) {
      const r = await refreshTokens(refreshToken, req);
      if (!r.ok) return failed(r);
      fresh = r.tokens;
      upstream = await call(fresh.access_token);
    }
  } catch {
    return errorJson(503, "The server is unreachable. Check that the API is running and try again.", "UPSTREAM_DOWN");
  }

  const headers = new Headers({ "cache-control": "no-store" });
  for (const name of PASS_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  const res = new NextResponse(upstream.status === 204 ? null : upstream.body, { status: upstream.status, headers });
  if (fresh) setTokens(res, fresh);
  if (upstream.status === 401) clearTokens(res);
  return res;
}
