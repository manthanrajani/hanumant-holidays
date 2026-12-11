import type { NextRequest } from "next/server";
import { apiUrl, clearTokens, errorJson, forwardedHeaders, isTrustedMutation, withSession } from "@/lib/admin/bff";

/** POST {current_password, new_password}. FastAPI signs out every session, so the cookies go too. */
export async function POST(req: NextRequest) {
  if (!isTrustedMutation(req)) return errorJson(403, "Request blocked", "CSRF_REJECTED");
  const body = await req.text();
  const res = await withSession(req, (token) =>
    fetch(apiUrl("auth/change-password"), {
      method: "POST",
      headers: { ...forwardedHeaders(req), "content-type": "application/json", authorization: `Bearer ${token}` },
      body,
      cache: "no-store",
    }),
  );
  if (res.ok) clearTokens(res);
  return res;
}
