import "server-only";
import type { Db } from "./db";
import { isProduction } from "./env";
import { allow } from "./rate-limit";

/**
 * Who can log in while the app is private: ALLOWED_EMAILS, separated by commas.
 * An entry such as "@lumarsoft.com" allows a whole domain, and "*" opens the app
 * to everyone. In production an empty list means nobody.
 */
export function canLogIn(email: string, list = process.env.ALLOWED_EMAILS, production = isProduction) {
  const entries = (list ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (entries.length === 0) return !production;
  return entries.some((entry) => entry === "*" || (entry.startsWith("@") ? email.endsWith(entry) : email === entry));
}

const DAY = 24 * 60 * 60_000;

/**
 * Cap on emails per day for the whole app (MAIL_DAILY_LIMIT, 30 by default).
 * The provider account is shared with another product, whose emails must not
 * run out because somebody keeps asking for links here.
 */
export function hasMailLeft(db: Db, limit = Number(process.env.MAIL_DAILY_LIMIT || 30)) {
  return allow(db, "mail-day", "all", limit, DAY);
}
