import type { Metadata } from "next";
import Link from "next/link";
import { logout, removeAccount } from "@/app/actions";
import { SubmitButton } from "@/components/submit-button";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Cuenta" };

export default async function AccountPage() {
  const user = await requireUser();
  return (
    <div className="column">
      <h1>Tu cuenta</h1>
      <section className="card stack">
        <p>Entraste como <b>{user.email}</b>.</p>
        <div className="actions">
          <Link className="btn btn-light" href="/preguntas">Cambiar mis respuestas</Link>
          <form action={logout}><SubmitButton className="btn btn-light">Salir</SubmitButton></form>
        </div>
      </section>
      <section className="card stack">
        <h2>Borrar todo</h2>
        <p className="muted">Se borran tu cuenta, tus respuestas y todas tus facturas. Pasa en el momento y no se puede deshacer. Las copias de seguridad se borran solas a los 30 días.</p>
        <form action={removeAccount} className="stack">
          <label className="check">
            <input type="checkbox" name="confirm" required />
            <span>Entiendo que no voy a poder recuperar nada.</span>
          </label>
          <SubmitButton className="btn btn-danger">Borrar mi cuenta y mis facturas</SubmitButton>
        </form>
      </section>
    </div>
  );
}
