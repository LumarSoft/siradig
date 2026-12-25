import type { Metadata } from "next";
import Link from "next/link";
import { CATEGORY_INFO } from "@/lib/categories";
import { exactMoney } from "@/lib/format";
import { buildGuide } from "@/lib/guide";
import { activeCategories } from "@/lib/summary";
import { formatTaxId } from "@/lib/tax-id";
import { getDb } from "@/server/db";
import { listDocuments } from "@/server/documents";
import { requireProfile } from "@/server/session";

export const metadata: Metadata = { title: "Control" };

export default async function CheckPage() {
  const { user, profile } = await requireProfile();
  const documents = await listDocuments(getDb(), user.id);
  const guides = activeCategories(profile).map((c) => buildGuide(c, documents)).filter((g) => g.total > 0);
  const missing = guides.reduce((sum, g) => sum + g.total - g.done, 0);
  const rows = guides.flatMap((g) => g.issuers.filter((i) => i.done > 0).map((i) => ({ ...i, category: g.category })));

  return (
    <div className="column column-wide">
      <Link className="back" href="/cargar">← Cargar en SiRADIG</Link>
      <h1>Antes de enviar, <span className="soft">controlá.</span></h1>

      <section className="card stack">
        <h2>Tiene que sumar esto</h2>
        {rows.length ? (
          <>
            <p className="muted">Contamos solo lo que marcaste como cargado. Si en SiRADIG ves otro número, falta algo o hay un dato distinto.</p>
            <table className="breakdown">
              <thead><tr><th scope="col">Gasto</th><th scope="col">Cargado</th><th scope="col">En SiRADIG</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={`${r.category}-${r.cuit}`}>
                    <th scope="row">{CATEGORY_INFO[r.category].name}<small className="mono">{formatTaxId(r.cuit)}</small></th>
                    <td>{r.done} de {r.steps.length}</td>
                    <td>{exactMoney(r.expected)}{r.category === "rent" && <small>en «Monto Tope»</small>}{r.category === "education" && r.done > 1 && <small>entre {r.done} registros</small>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="fine">Los topes del año se aplican después. Por eso puede ser más de lo que viste en tu resultado.</p>
          </>
        ) : (
          <p className="muted">Todavía no marcaste nada como cargado.</p>
        )}
        {missing > 0 && (
          <p className="notice notice-warn">{missing === 1 ? "Queda 1 paso sin marcar." : `Quedan ${missing} pasos sin marcar.`} <Link href="/cargar">Ver cuáles</Link></p>
        )}
      </section>

      <section className="card stack">
        <h2>Presentar, lo hacés vos</h2>
        <ol className="numbered">
          <li>En SiRADIG, volvé a <b>Carga de Formulario</b> y apretá <b>Vista Previa</b>.</li>
          <li>Leé todo: tus datos, tu empleador y cada gasto. Lo que figure ahí es una declaración tuya.</li>
          <li>Si está bien, apretá <b>Enviar al Empleador</b> y después <b>Generar Presentación</b>.</li>
          <li>Esperá el mensaje que dice que la presentación fue generada y puesta a disposición de tu empleador.</li>
        </ol>
        <p className="muted">Tenés tiempo hasta el 31 de marzo de 2027. Si después te aparece otra factura, la agregás y volvés a presentar.</p>
      </section>

      <section className="card stack">
        <h2>Guardá tu respaldo</h2>
        <p className="muted">ARCA puede pedirte los comprobantes. Este archivo trae las facturas que subiste, ordenadas por gasto y por mes, y un resumen que se abre con Excel.</p>
        <div className="actions"><a className="btn btn-light" href="/api/respaldo" download>Descargar el respaldo</a></div>
      </section>
    </div>
  );
}
