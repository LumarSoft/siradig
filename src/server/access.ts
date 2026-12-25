import "server-only";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { sha256 } from "./crypto";
import type { Db } from "./db";
import { isProduction } from "./env";
import { allow } from "./rate-limit";
import { invites, users, type User } from "./schema";

const entriesOf = (list = "") => list.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);

/**
 * Who can log in while the app is private: ALLOWED_EMAILS, separated by commas.
 * An entry such as "@lumarsoft.com" allows a whole domain, and "*" opens the app
 * to everyone. In production an empty list means nobody.
 */
export function canLogIn(email: string, list = process.env.ALLOWED_EMAILS, production = isProduction) {
  const entries = entriesOf(list);
  if (entries.length === 0) return !production;
  return entries.some((entry) => entry === "*" || (entry.startsWith("@") ? email.endsWith(entry) : email === entry));
}

/** Whether a new person needs an invite, so the login page can say it. */
export function isPrivate(list = process.env.ALLOWED_EMAILS, production = isProduction) {
  const entries = entriesOf(list);
  return entries.length === 0 ? production : !entries.includes("*");
}

/** Whether an invite link still lets new people in. */
export async function isInviteOpen(db: Db, code: string) {
  const open = and(eq(invites.codeHash, sha256(code)), isNull(invites.closedAt));
  return (await db.select({ hash: invites.codeHash }).from(invites).where(open)).length > 0;
}

/** Whether the email has an account that came in with an invite. It outlives the invite. */
export async function wasInvited(db: Db, email: string) {
  const invited = and(eq(users.email, email), isNotNull(users.invitedAt));
  return (await db.select({ id: users.id }).from(users).where(invited)).length > 0;
}

export const hasAccess = (user: Pick<User, "email" | "invitedAt">) => user.invitedAt !== null || canLogIn(user.email);

const DAY = 24 * 60 * 60_000;

/**
 * Cap on emails per day for the whole app (MAIL_DAILY_LIMIT, 30 by default).
 * The provider account is shared with another product, whose emails must not
 * run out because somebody keeps asking for links here.
 */
export function hasMailLeft(db: Db, limit = Number(process.env.MAIL_DAILY_LIMIT || 30)) {
  return allow(db, "mail-day", "all", limit, DAY);
}
