import type { Metadata } from "next";
import Link from "next/link";
import { CATEGORY_INFO } from "@/lib/categories";
import { buildGuide } from "@/lib/guide";
import { activeCategories } from "@/lib/summary";
import { getDb } from "@/server/db";
import { listDocuments } from "@/server/documents";
import { requireProfile } from "@/server/session";

export const metadata: Metadata = { title: "Cargar" };

export default async function LoadPage() {
  const { user, profile } = await requireProfile();
  const documents = await listDocuments(getDb(), user.id);
  const active = activeCategories(profile);
  const guides = active.map((c) => buildGuide(c, documents)).filter((g) => g.total > 0);
  const toReview = documents.filter((d) => d.status === "review" && active.includes(d.category)).length;

  if (guides.length === 0)
    return (
      <div className="column">
        <h1>Todavía no hay nada para cargar. <span className="soft">Faltan las facturas.</span></h1>
        <p className="lead">Cuando tengas al menos una factura lista, acá aparece el paso a paso para llevarla a SiRADIG.</p>
        <Link className="btn btn-dark" href="/facturas">Ir a mis facturas</Link>
      </div>
    );

  const done = guides.reduce((sum, g) => sum + g.done, 0);
  const total = guides.reduce((sum, g) => sum + g.total, 0);
  return (
    <div className="column column-wide">
      <h1>Cargalo en SiRADIG. <span className="soft">Copiar y pegar.</span></h1>
      <p className="lead">Te damos cada dato en el orden en que el formulario lo pide. Lo ideal es tener SiRADIG abierto en la computadora y esta pantalla al lado o en el celular.</p>
      <p className="notice">Tu clave fiscal va solo en la página de ARCA. Nosotros nunca te la vamos a pedir, ni acá ni por mail.</p>

      <section className="card stack">
        <h2>1. Entrá a SiRADIG</h2>
        <ol className="numbered">
          <li>Entrá a <a href="https://www.arca.gob.ar" target="_blank" rel="noreferrer">arca.gob.ar</a> con tu CUIL y tu clave fiscal.</li>
          <li>Buscá el servicio <b>SiRADIG - Trabajador</b>. Si no te aparece, sumalo con <b>Agregar</b>.</li>
          <li>Elegí tu nombre, el período <b>2026</b> y apretá <b>Crear Nuevo Borrador</b>. Si ya tenías uno empezado, seguí con ese.</li>
          <li>Si es tu primera vez, completá <b>Datos Personales</b> y <b>Empleadores</b>. Tu empleador tiene que figurar como agente de retención.</li>
          <li>Entrá a <b>Carga de Formulario</b> y abrí <b>3 - Deducciones y desgravaciones</b>.</li>
        </ol>
      </section>

      <section className="card stack">
        <header className="card-head">
          <h2>2. Cargá cada gasto</h2>
          <span className="mono muted">{done} de {total}</span>
        </header>
        <ul className="docs">
          {guides.map((g) => (
            <li key={g.category}>
              <Link className="doc" href={`/cargar/${CATEGORY_INFO[g.category].slug}`}>
                <span className="doc-main"><b>{CATEGORY_INFO[g.category].name}</b></span>
                <span className="doc-amount">{g.done} de {g.total}</span>
                <span className={`status status-${g.done === g.total ? "ready" : "excluded"}`}>{g.done === g.total ? "Listo" : g.done ? "Seguir" : "Empezar"}</span>
              </Link>
            </li>
          ))}
        </ul>
        {toReview > 0 && (
          <p className="notice notice-warn">
            {toReview === 1 ? "Te queda 1 factura por revisar, así que no está acá." : `Te quedan ${toReview} facturas por revisar, así que no están acá.`} <Link href="/facturas">Revisar</Link>
          </p>
        )}
      </section>

      <section className="card stack">
        <h2>3. Controlá y presentá</h2>
        <p className="muted">Comparamos los totales y te mostramos qué mirar antes de enviar. El formulario lo presentás vos: tenés tiempo hasta el 31 de marzo de 2027.</p>
        <Link className={done === total ? "btn btn-dark" : "btn btn-light"} href="/cargar/control">Ir al control</Link>
      </section>
    </div>
  );
}
