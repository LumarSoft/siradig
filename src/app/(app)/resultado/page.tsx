import type { Metadata } from "next";
import Link from "next/link";
import { CATEGORY_INFO, MONTHS } from "@/lib/categories";
import { TABLES } from "@/lib/calc";
import { dateText, money } from "@/lib/format";
import { activeCategories, summarize } from "@/lib/summary";
import { getDb } from "@/server/db";
import { listDocuments } from "@/server/documents";
import { requireProfile } from "@/server/session";

export const metadata: Metadata = { title: "Resultado" };

const list = new Intl.ListFormat("es-AR", { type: "conjunction" });

export default async function ResultPage() {
  const { user, profile } = await requireProfile();
  const documents = await listDocuments(getDb(), user.id);
  const { paid, estimate: e, pending, gaps } = summarize(profile, documents);
  const rows = activeCategories(profile).filter((c) => paid[c] > 0);

  if (e.taxBefore === 0)
    return (
      <div className="column">
        <h1>Con ese sueldo, <span className="soft">en 2026 no te retuvieron Ganancias.</span></h1>
        <p className="lead">No hay nada para recuperar. Si el sueldo que pusiste no es el correcto, cambialo.</p>
        <Link className="btn btn-light" href="/preguntas">Cambiar mis respuestas</Link>
      </div>
    );
  if (rows.length === 0)
    return (
      <div className="column">
        <h1>Todavía no hay cuenta. <span className="soft">Faltan las facturas.</span></h1>
        <p className="lead">Cuando tengas al menos una factura lista, acá aparece cuánto pagarías de menos.</p>
        <Link className="btn btn-dark" href="/facturas">Ir a mis facturas</Link>
      </div>
    );

  return (
    <div className="column column-wide">
      <section className="panel result">
        <div className="card">
          <p className="result-line">Pagarías unos <span className="figure figure-lg"><span className="hl">{money(e.saving)}</span></span> menos por año.</p>
          <p className="muted">Lo verías en el recibo de abril o mayo de 2027, cuando tu empleador hace la liquidación anual.</p>
          <table className="breakdown">
            <thead><tr><th scope="col">Gasto</th><th scope="col">Facturas</th><th scope="col">Se puede restar</th></tr></thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c}>
                  <th scope="row">{CATEGORY_INFO[c].name}</th>
                  <td>{money(paid[c])}</td>
                  <td>{money(e.allowed[c])}{c === "rent" ? <small>{e.allowed.rent < paid.rent * TABLES.caps.rentRate - 1 ? "el tope" : "el 40%"}</small> : e.allowed[c] < paid[c] - 1 && <small>el tope</small>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <details className="steps">
            <summary>Mirá la cuenta</summary>
            <ol>
              <li><span>Sueldo bruto del año, con aguinaldo</span><b>{money(e.gross)}</b></li>
              <li><span>Aportes (17%, con tope)</span><b>− {money(e.contributions)}</b></li>
              <li><span>Deducciones que ya te aplica tu empleador</span><b>− {money(e.personal)}</b></li>
              <li><span>Impuesto sin cargar nada</span><b>{money(e.taxBefore)}</b></li>
              <li><span>Gastos que se restan</span><b>− {money(e.allowedTotal)}</b></li>
              <li><span>Impuesto cargando tus gastos</span><b>{money(e.taxAfter)}</b></li>
              <li className="total"><span>Diferencia</span><b>{money(e.saving)}</b></li>
            </ol>
          </details>
        </div>
        <p className="fine">Es una estimación hecha con las tablas de ARCA para {TABLES.period}, consultadas el {dateText(TABLES.checkedOn)}. Supone el mismo sueldo todo el año y que no habías cargado nada en SiRADIG. La cuenta final la hace tu empleador.</p>
      </section>

      {(gaps.length > 0 || pending > 0) && (
        <section className="card stack">
          <h2>Lo que falta</h2>
          <ul className="points">
            {gaps.map((g) => (
              <li key={g.category}>
                <b>{CATEGORY_INFO[g.category].name}: {list.format(g.months.map((m) => MONTHS[m - 1]))}.</b>{" "}
                {g.extraSaving >= 1 ? `Si pagaste parecido al resto, sumarían unos ${money(g.extraSaving)}.` : "No cambiarían el resultado."}
              </li>
            ))}
            {pending > 0 && <li><b>{pending === 1 ? "Una factura por revisar." : `${pending} facturas por revisar.`}</b> No están sumadas.</li>}
          </ul>
          <Link className="btn btn-light" href="/facturas">Ir a mis facturas</Link>
        </section>
      )}

      <section className="card stack">
        <h2>Ahora falta cargarlo</h2>
        <p className="muted">Tu empleador solo cuenta lo que figura en SiRADIG. Te mostramos qué va en cada casillero, y lo presentás vos.</p>
        <div className="actions"><Link className="btn btn-dark" href="/cargar">Cargarlo en SiRADIG</Link></div>
      </section>
    </div>
  );
}
