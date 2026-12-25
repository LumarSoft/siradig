import "server-only";
import { lt, sql } from "drizzle-orm";
import { sha256 } from "./crypto";
import type { Db } from "./db";
import { rateLimits } from "./schema";

/** Counts one attempt. Returns false once `limit` is passed within the window. */
export async function allow(db: Db, name: string, subject: string, limit: number, windowMs: number) {
  const now = new Date();
  await db.delete(rateLimits).where(lt(rateLimits.resetAt, now));
  const [row] = await db
    .insert(rateLimits)
    .values({ key: sha256(`${name}:${subject}`), count: 1, resetAt: new Date(now.getTime() + windowMs) })
    .onConflictDoUpdate({ target: rateLimits.key, set: { count: sql`${rateLimits.count} + 1` } })
    .returning({ count: rateLimits.count });
  return row.count <= limit;
}
