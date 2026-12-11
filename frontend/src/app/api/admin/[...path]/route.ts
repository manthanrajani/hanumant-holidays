import type { NextRequest } from "next/server";
import { apiUrl, errorJson, forwardedHeaders, isTrustedMutation, withSession } from "@/lib/admin/bff";

/**
 * /api/admin/<path> → FastAPI /api/v1/admin/<path>, signed in as the current admin user.
 * Bodies (JSON or multipart uploads) and responses (JSON, CSV, PDF) pass through unchanged.
 */
async function handle(req: NextRequest, ctx: RouteContext<"/api/admin/[...path]">) {
  if (!isTrustedMutation(req)) return errorJson(403, "Request blocked", "CSRF_REJECTED");
  const { path } = await ctx.params;
  if (path.some((p) => p === ".." || p === ".")) return errorJson(400, "Invalid path", "BAD_REQUEST");

  const target = apiUrl(`admin/${path.map(encodeURIComponent).join("/")}`) + req.nextUrl.search;
  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  const body = hasBody ? await req.arrayBuffer() : undefined;
  const contentType = req.headers.get("content-type");

  return withSession(req, (token) =>
    fetch(target, {
      method: req.method,
      headers: {
        ...forwardedHeaders(req),
        ...(contentType && hasBody ? { "content-type": contentType } : {}),
        authorization: `Bearer ${token}`,
      },
      body: body && body.byteLength ? body : undefined,
      cache: "no-store",
    }),
  );
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };
