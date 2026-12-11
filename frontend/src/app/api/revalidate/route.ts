import { revalidateTag } from "next/cache";
import { timingSafeEqual } from "node:crypto";

/**
 * POST /api/revalidate
 * Called by the FastAPI backend after admin edits:
 *   { "secret": "...", "tags": ["packages", "package:kashmir-paradise-6-days"] }
 */
export async function POST(req: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  const body = (await req.json().catch(() => null)) as { secret?: string; tags?: unknown } | null;

  const given = Buffer.from(String(body?.secret ?? ""));
  const expected = Buffer.from(secret ?? "");
  if (!secret || given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return Response.json({ detail: "Invalid secret", code: "UNAUTHORIZED" }, { status: 401 });
  }

  const tags = Array.isArray(body?.tags) ? body.tags.filter((t): t is string => typeof t === "string" && t.length <= 256) : [];
  if (!tags.length) return Response.json({ detail: "No tags given", code: "VALIDATION_ERROR" }, { status: 400 });

  // Expire now (not stale-while-revalidate) so the next visitor already sees the admin's edit.
  for (const tag of tags) revalidateTag(tag, { expire: 0 });
  return Response.json({ revalidated: tags });
}
