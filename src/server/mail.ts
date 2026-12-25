import "server-only";
import { isProduction } from "./env";

/**
 * Sends the login link. No provider has been chosen yet: in development the
 * link goes to the terminal, and production refuses to pretend it was sent.
 */
export async function sendLoginLink(email: string, link: string) {
  if (isProduction) throw new Error("No email provider is configured");
  console.log(`\n[login link] ${email}\n${link}\n`);
}
