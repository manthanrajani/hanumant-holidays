import { NextResponse, type NextRequest } from "next/server";
import {
  apiUrl,
  clearTokens,
  errorJson,
  forwardedHeaders,
  isTrustedMutation,
  REFRESH_COOKIE,
  setTokens,
  withSession,
  type Tokens,
} from "@/lib/admin/bff";

/** GET: the signed-in user (refreshing the session if needed). */
export async function GET(req: NextRequest) {
  return withSession(req, (token) =>
    fetch(apiUrl("auth/me"), {
      headers: { ...forwardedHeaders(req), authorization: `Bearer ${token}` },
      cache: "no-store",
    }),
  );
}

/** POST {email, password}: sign in and keep the tokens in httpOnly cookies. */
export async function POST(req: NextRequest) {
  if (!isTrustedMutation(req)) return errorJson(403, "Request blocked", "CSRF_REJECTED");
  const creds = (await req.json().catch(() => null)) as { email?: unknown; password?: unknown } | null;
  if (typeof creds?.email !== "string" || typeof creds.password !== "string") {
    return errorJson(422, "Enter your email and password", "VALIDATION_ERROR");
  }

  let login: Response;
  try {
    login = await fetch(apiUrl("auth/login"), {
      method: "POST",
      headers: { ...forwardedHeaders(req), "content-type": "application/json" },
      body: JSON.stringify({ email: creds.email, password: creds.password }),
      cache: "no-store",
    });
  } catch {
    return errorJson(503, "The server is unreachable. Check that the API is running.", "UPSTREAM_DOWN");
  }
  if (!login.ok) {
    const headers: Record<string, string> = { "cache-control": "no-store" };
    const retry = login.headers.get("retry-after");
    if (retry) headers["retry-after"] = retry;
    return new NextResponse(login.body, { status: login.status, headers: { ...headers, "content-type": "application/json" } });
  }

  const tokens = (await login.json()) as Tokens;
  const me = await fetch(apiUrl("auth/me"), {
    headers: { ...forwardedHeaders(req), authorization: `Bearer ${tokens.access_token}` },
    cache: "no-store",
  });
  const res = NextResponse.json(await me.json(), { status: me.status, headers: { "cache-control": "no-store" } });
  if (me.ok) setTokens(res, tokens);
  return res;
}

/** DELETE: sign out (revokes the refresh token chain in FastAPI). */
export async function DELETE(req: NextRequest) {
  if (!isTrustedMutation(req)) return errorJson(403, "Request blocked", "CSRF_REJECTED");
  const refreshToken = req.cookies.get(REFRESH_COOKIE)?.value;
  if (refreshToken) {
    await fetch(apiUrl("auth/logout"), {
      method: "POST",
      headers: { ...forwardedHeaders(req), "content-type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
      cache: "no-store",
    }).catch(() => undefined);
  }
  const res = NextResponse.json({ detail: "Signed out" }, { headers: { "cache-control": "no-store" } });
  clearTokens(res);
  return res;
}
