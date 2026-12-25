import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { acceptDataUse } from "@/app/actions";
import { SubmitButton } from "@/components/submit-button";
import { hasConsent, requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Tus datos" };

export default async function WelcomePage() {
  if (hasConsent(await requireUser())) redirect("/facturas");
  return (
    <div className="column">
      <h1>Primero, tus datos. <span className="soft">Sin letra chica.</span></h1>
      {/* Changing this text means changing DATA_CONSENT_VERSION. */}
      <ul className="card points">
        <li><b>Para qué los usamos.</b> Para leer tus facturas, hacer tu cuenta y mostrarte qué cargar en SiRADIG. Para nada más.</li>
        <li><b>Hay datos sensibles.</b> Algunas facturas dicen cosas de tu salud o de tu familia. Las guardamos cifradas.</li>
        <li><b>Dónde quedan.</b> En servidores que pueden estar fuera de Argentina.</li>
        <li><b>Cómo las leemos.</b> Por el código QR de la factura, sin inteligencia artificial. Si eso cambia, te volvemos a preguntar.</li>
        <li><b>Borrás todo cuando quieras.</b> Desde tu cuenta, en el momento. Las copias de seguridad se borran solas a los 30 días.</li>
      </ul>
      <form action={acceptDataUse} className="stack">
        <label className="check">
          <input type="checkbox" name="accept" required />
          <span>Acepto que usen mis datos, incluidos los de salud, de esta manera.</span>
        </label>
        <SubmitButton className="btn btn-dark btn-block">Seguir</SubmitButton>
      </form>
    </div>
  );
}
