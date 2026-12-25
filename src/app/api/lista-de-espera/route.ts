import { z } from "zod";
import { normalizeEmail } from "@/server/auth";
import { getDb } from "@/server/db";
import { allow } from "@/server/rate-limit";
import { waitlist } from "@/server/schema";
import { clientIp } from "@/server/session";

/** Where the landing is served from. Without it, only this site can call. */
function cors(request: Request): Record<string, string> {
  const landing = process.env.LANDING_ORIGIN;
  if (!landing || request.headers.get("origin") !== landing) return {};
  return { "Access-Control-Allow-Origin": landing, "Access-Control-Allow-Headers": "Content-Type", Vary: "Origin" };
}

export function OPTIONS(request: Request) {
  return new Response(null, { status: 204, headers: cors(request) });
}

export async function POST(request: Request) {
  const headers = cors(request);
  const body = z.object({ email: z.string() }).safeParse(await request.json().catch(() => null));
  const email = z.email().max(254).safeParse(normalizeEmail(body.data?.email ?? ""));
  if (!email.success) return Response.json({ error: "invalid-email" }, { status: 400, headers });

  const db = getDb();
  if (!(await allow(db, "waitlist", await clientIp(), 10, 60 * 60_000)))
    return Response.json({ error: "too-many" }, { status: 429, headers });
  // Same answer for a repeated address: it does not reveal who is on the list.
  await db.insert(waitlist).values({ email: email.data }).onDuplicateKeyUpdate({ set: { email: email.data } });
  return Response.json({ ok: true }, { status: 201, headers });
}
