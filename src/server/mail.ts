import "server-only";
import { PRODUCT_NAME } from "@/lib/consent";
import { LOGIN_LINK_MINUTES } from "./auth";
import { isProduction } from "./env";

export function loginMessage(link: string) {
  return {
    subject: `Tu enlace para entrar a ${PRODUCT_NAME}`,
    text: [
      "Hola:",
      `Abrí este enlace para entrar. Sirve una sola vez y vence en ${LOGIN_LINK_MINUTES} minutos.`,
      link,
      "Si no lo pediste vos, ignorá este mail: nadie puede entrar sin el enlace.",
      "Nunca te vamos a pedir la clave fiscal, ni por mail ni en la página.",
    ].join("\n\n"),
  };
}

/**
 * Sends the login link with Resend (https://resend.com/docs/api-reference/emails/send-email).
 * In development, without an API key, the link goes to the terminal.
 */
export async function sendLoginLink(email: string, link: string) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM;
  if (!key || !from) {
    if (isProduction) throw new Error("RESEND_API_KEY and MAIL_FROM are required in production");
    console.log(`\n[login link] ${email}\n${link}\n`);
    return;
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: `${PRODUCT_NAME} <${from}>`, to: [email], ...loginMessage(link) }),
    signal: AbortSignal.timeout(10_000),
  });
  // The body of an error can repeat the address, so only the status is reported.
  if (!response.ok) throw new Error(`The email provider answered ${response.status}`);
}
