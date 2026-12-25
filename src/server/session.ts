import "server-only";
import { eq } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { DATA_CONSENT_VERSION } from "@/lib/consent";
import { canLogIn } from "./access";
import { endSession, findSessionUser, SESSION_DAYS } from "./auth";
import { getDb } from "./db";
import { isProduction } from "./env";
import { profiles } from "./schema";

const COOKIE = isProduction ? "__Host-session" : "session";

export async function setSessionCookie(token: string) {
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function clearSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await endSession(await getDb(), token);
  jar.set(COOKIE, "", { httpOnly: true, secure: isProduction, sameSite: "lax", path: "/", maxAge: 0 });
}

export const getUser = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value;
  const user = token ? await findSessionUser(await getDb(), token) : null;
  // Checked on every request: taking someone off the list closes their session too.
  return user && canLogIn(user.email) ? user : null;
});

export async function requireUser() {
  return (await getUser()) ?? redirect("/entrar");
}

export const hasConsent = (user: { dataConsentVersion: string | null }) =>
  user.dataConsentVersion === DATA_CONSENT_VERSION;

/** A signed-in person who accepted the current data consent. */
export async function requireConsent() {
  const user = await requireUser();
  if (!hasConsent(user)) redirect("/bienvenida");
  return user;
}

export const getProfile = cache(async (userId: string) => {
  const db = await getDb();
  const [profile] = await db.select().from(profiles).where(eq(profiles.userId, userId));
  return profile ?? null;
});

/** Everything the inner screens need: person, consent and answers. */
export async function requireProfile() {
  const user = await requireConsent();
  const profile = (await getProfile(user.id)) ?? redirect("/preguntas");
  return { user, profile };
}

export async function clientIp() {
  const forwarded = (await headers()).get("x-forwarded-for");
  return forwarded?.split(",")[0].trim() || "unknown";
}
