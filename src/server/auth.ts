import "server-only";
import { and, eq, gt, isNull, lt } from "drizzle-orm";
import { newToken, sha256 } from "./crypto";
import type { Db } from "./db";
import { allow } from "./rate-limit";
import { loginTokens, sessions, users, type User } from "./schema";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
export const LOGIN_LINK_MINUTES = 15;
export const SESSION_DAYS = 30;

export const normalizeEmail = (value: string) => value.trim().toLowerCase();

/**
 * Creates a login link token, or null when there were too many attempts.
 * It never says whether the email already has an account.
 * `invited` marks the account as coming from an invite once the link is used.
 */
export async function createLoginToken(db: Db, email: string, ip: string, invited = false): Promise<string | null> {
  const byEmail = await allow(db, "login-email", email, 5, 15 * MINUTE);
  const byIp = await allow(db, "login-ip", ip, 30, 60 * MINUTE);
  if (!byEmail || !byIp) return null;

  await db.delete(loginTokens).where(lt(loginTokens.expiresAt, new Date(Date.now() - DAY)));
  const token = newToken();
  await db.insert(loginTokens).values({
    tokenHash: sha256(token),
    email,
    invited,
    expiresAt: new Date(Date.now() + LOGIN_LINK_MINUTES * MINUTE),
  });
  return token;
}

const isUsable = (token: string) =>
  and(eq(loginTokens.tokenHash, sha256(token)), isNull(loginTokens.usedAt), gt(loginTokens.expiresAt, new Date()));

/** Email behind a link that still works. Looking does not use the link up. */
export async function peekLoginToken(db: Db, token: string): Promise<string | null> {
  const [row] = await db.select({ email: loginTokens.email }).from(loginTokens).where(isUsable(token));
  return row?.email ?? null;
}

/** Uses the link up and opens a session. The account is created on first login. */
export async function redeemLoginToken(db: Db, token: string): Promise<string | null> {
  return db.transaction(async (tx) => {
    // A single conditional update, so two simultaneous clicks cannot both win.
    const [result] = await tx.update(loginTokens).set({ usedAt: new Date() }).where(isUsable(token));
    if (result.affectedRows !== 1) return null;
    const [{ email, invited }] = await tx
      .select({ email: loginTokens.email, invited: loginTokens.invited })
      .from(loginTokens)
      .where(eq(loginTokens.tokenHash, sha256(token)));

    const account = invited ? { email, invitedAt: new Date() } : { email };
    await tx.insert(users).values(account).onDuplicateKeyUpdate({ set: account });
    const [user] = await tx.select({ id: users.id }).from(users).where(eq(users.email, email));

    const session = newToken();
    await tx.delete(sessions).where(lt(sessions.expiresAt, new Date()));
    await tx.insert(sessions).values({
      tokenHash: sha256(session),
      userId: user.id,
      expiresAt: new Date(Date.now() + SESSION_DAYS * DAY),
    });
    return session;
  });
}

export async function findSessionUser(db: Db, session: string): Promise<User | null> {
  const [row] = await db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, sha256(session)), gt(sessions.expiresAt, new Date())));
  return row?.user ?? null;
}

export async function endSession(db: Db, session: string) {
  await db.delete(sessions).where(eq(sessions.tokenHash, sha256(session)));
}

/** Removes the person and, by cascade, everything they uploaded. */
export async function deleteAccount(db: Db, user: Pick<User, "id" | "email">) {
  await db.transaction(async (tx) => {
    await tx.delete(loginTokens).where(eq(loginTokens.email, user.email));
    await tx.delete(users).where(eq(users.id, user.id));
  });
}
