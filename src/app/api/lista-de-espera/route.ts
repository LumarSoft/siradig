import { eq } from "drizzle-orm";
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
  return {
    "Access-Control-Allow-Origin": landing,
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, DELETE",
    Vary: "Origin",
  };
}

/** The address in the request, or null when it is not a valid one. */
async function readEmail(request: Request) {
  const body = z.object({ email: z.string() }).safeParse(await request.json().catch(() => null));
  return z.email().max(254).safeParse(normalizeEmail(body.data?.email ?? "")).data ?? null;
}

export function OPTIONS(request: Request) {
  return new Response(null, { status: 204, headers: cors(request) });
}

export async function POST(request: Request) {
  const headers = cors(request);
  const email = await readEmail(request);
  if (!email) return Response.json({ error: "invalid-email" }, { status: 400, headers });

  const db = getDb();
  if (!(await allow(db, "waitlist", await clientIp(), 10, 60 * 60_000)))
    return Response.json({ error: "too-many" }, { status: 429, headers });
  // Same answer for a repeated address: it does not reveal who is on the list.
  await db.insert(waitlist).values({ email }).onDuplicateKeyUpdate({ set: { email } });
  return Response.json({ ok: true }, { status: 201, headers });
}

/**
 * Takes an address off the list. It does not ask to prove who it belongs to:
 * the worst outcome is a missed announcement, and leaving has to be easy.
 */
export async function DELETE(request: Request) {
  const headers = cors(request);
  const email = await readEmail(request);
  if (!email) return Response.json({ error: "invalid-email" }, { status: 400, headers });

  const db = getDb();
  // Counted apart from sign-ups, so those never get in the way of leaving.
  if (!(await allow(db, "waitlist-leave", await clientIp(), 10, 60 * 60_000)))
    return Response.json({ error: "too-many" }, { status: 429, headers });
  // Same answer whether or not it was there: it does not reveal who is on the list.
  await db.delete(waitlist).where(eq(waitlist.email, email));
  return Response.json({ ok: true }, { headers });
}
