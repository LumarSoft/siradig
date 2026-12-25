import type { Metadata } from "next";
import Link from "next/link";
import { confirmLogin } from "@/app/actions";
import { Brand } from "@/components/brand";
import { SubmitButton } from "@/components/submit-button";
import { maskEmail } from "@/lib/format";
import { peekLoginToken } from "@/server/auth";
import { getDb } from "@/server/db";

export const metadata: Metadata = { title: "Entrar" };

// Opening the page does not use the link up. Mail scanners open every link they
// find, so the session only starts when the person presses the button.
export default async function ConfirmPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const email = await peekLoginToken(await getDb(), token);
  return (
    <main className="narrow">
      <Brand />
      {email ? (
        <>
          <h1>Ya casi estás.</h1>
          <p className="lead">Vas a entrar como <b>{maskEmail(email)}</b>.</p>
          <form action={confirmLogin}>
            <input type="hidden" name="token" value={token} />
            <SubmitButton className="btn btn-dark btn-block">Entrar</SubmitButton>
          </form>
        </>
      ) : (
        <>
          <h1>Este enlace ya no sirve.</h1>
          <p className="lead">Cada enlace se usa una sola vez y vence en 15 minutos.</p>
          <Link className="btn btn-dark btn-block" href="/entrar">Pedir otro</Link>
        </>
      )}
    </main>
  );
}
