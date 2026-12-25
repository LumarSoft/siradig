import "server-only";
import { isProduction } from "./env";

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
