import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Brand } from "@/components/brand";
import { LoginForm } from "@/components/login-form";
import { isPrivate } from "@/server/access";
import { getUser } from "@/server/session";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ vencido?: string; borrado?: string }> }) {
  if (await getUser()) redirect("/facturas");
  const { vencido, borrado } = await searchParams;
  const inviteOnly = isPrivate();
  return (
    <main className="narrow">
      <Brand />
      <h1>Entrá con tu mail. <span className="soft">Sin contraseña.</span></h1>
      <p className="lead">Te mandamos un enlace para entrar.{!inviteOnly && " Si es tu primera vez, la cuenta se crea sola."}</p>
      {inviteOnly && (
        <p className="notice"><b>¿Es tu primera vez?</b> Por ahora se entra con invitación: abrí el link completo que te pasaron. Desde acá entran quienes ya tienen cuenta.</p>
      )}
      {vencido && <p className="notice notice-warn">Ese enlace ya se usó o venció. Pedí uno nuevo.</p>}
      {borrado && <p className="notice notice-ok">Listo. Borramos tu cuenta y todas tus facturas.</p>}
      <LoginForm inviteOnly={inviteOnly} />
      <p className="fine">Acá nunca te vamos a pedir la clave fiscal. No somos ARCA ni tenemos relación con ARCA.</p>
    </main>
  );
}
