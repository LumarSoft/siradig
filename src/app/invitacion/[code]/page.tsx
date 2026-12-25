import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Brand } from "@/components/brand";
import { LoginForm } from "@/components/login-form";
import { PRODUCT_NAME } from "@/lib/consent";
import { isInviteOpen } from "@/server/access";
import { getDb } from "@/server/db";
import { getUser } from "@/server/session";

const title = `Te invitaron a probar ${PRODUCT_NAME}`;
const description = "Subís las facturas de tus gastos y ves cuánto podrías recuperar de Ganancias.";
// Chat apps show this when somebody shares the link.
export const metadata: Metadata = { title: { absolute: title }, description, openGraph: { title, description, locale: "es_AR" } };

export default async function InvitePage({ params }: { params: Promise<{ code: string }> }) {
  if (await getUser()) redirect("/facturas");
  const { code } = await params;
  const open = await isInviteOpen(getDb(), code);
  return (
    <main className="narrow">
      <Brand />
      {open ? (
        <>
          <h1>Te invitaron a probar {PRODUCT_NAME}.</h1>
          <p className="lead">
            Subís las facturas de tus gastos, ves cuánto podrías recuperar de Ganancias y qué cargar en SiRADIG. Entrás con tu mail, sin contraseña.
          </p>
          <p className="notice notice-warn">
            Es una versión de prueba y los números son estimados. Antes de presentar algo, revisalo bien o consultá a un contador.
          </p>
          <LoginForm invite={code} />
          <p className="fine">Acá nunca te vamos a pedir la clave fiscal. No somos ARCA ni tenemos relación con ARCA.</p>
        </>
      ) : (
        <>
          <h1>Esta invitación ya no funciona.</h1>
          <p className="lead">Pedile una nueva a quien te la pasó. Si ya tenés cuenta, entrá con tu mail.</p>
          <Link className="btn btn-dark btn-block" href="/entrar">Entrar</Link>
        </>
      )}
    </main>
  );
}
