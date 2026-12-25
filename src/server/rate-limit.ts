import "server-only";
import { eq, lt, sql } from "drizzle-orm";
import { sha256 } from "./crypto";
import type { Db } from "./db";
import { rateLimits } from "./schema";

/** Counts one attempt. Returns false once `limit` is passed within the window. */
export async function allow(db: Db, name: string, subject: string, limit: number, windowMs: number) {
  const now = new Date();
  await db.delete(rateLimits).where(lt(rateLimits.resetAt, now));
  const key = sha256(`${name}:${subject}`);
  await db
    .insert(rateLimits)
    .values({ key, count: 1, resetAt: new Date(now.getTime() + windowMs) })
    .onDuplicateKeyUpdate({ set: { count: sql`${rateLimits.count} + 1` } });
  // Attempts arriving together may read a higher count than their own: stricter, never looser.
  const [row] = await db.select({ count: rateLimits.count }).from(rateLimits).where(eq(rateLimits.key, key));
  return (row?.count ?? 1) <= limit;
}
