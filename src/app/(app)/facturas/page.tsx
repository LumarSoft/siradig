import type { Metadata } from "next";
import Link from "next/link";
import { addByHand } from "@/app/actions";
import { SubmitButton } from "@/components/submit-button";
import { Uploader } from "@/components/uploader";
import { CATEGORIES, CATEGORY_INFO, KIND_INFO, kindsOf, MONTHS, type Category } from "@/lib/categories";
import { dateText, money } from "@/lib/format";
import { activeCategories, summarize } from "@/lib/summary";
import { getDb } from "@/server/db";
import { listDocuments, type DocumentView } from "@/server/documents";
import { requireProfile } from "@/server/session";

export const metadata: Metadata = { title: "Facturas" };

const STATUS = { ready: "Listo", review: "Revisá", excluded: "No entra" } as const;

function DocumentRow({ doc }: { doc: DocumentView }) {
  const month = doc.periodMonth ? MONTHS[doc.periodMonth - 1] : null;
  const detail = [doc.kind && KIND_INFO[doc.kind].name, doc.issueDate && dateText(doc.issueDate)].filter(Boolean).join(" · ");
  return (
    <li>
      <Link className="doc" href={`/facturas/${doc.id}`}>
        <span className="doc-main">
          <b>{month ?? doc.fileName ?? "Sin fecha"}</b>
          <small>{doc.issues[0] ?? detail}</small>
        </span>
        <span className="doc-amount">{doc.amount ? money(doc.amount) : "—"}</span>
        <span className={`status status-${doc.status}`}>{STATUS[doc.status]}</span>
      </Link>
    </li>
  );
}

function progressText(category: Category, docs: DocumentView[]) {
  const ready = docs.filter((d) => d.status === "ready");
  if (!CATEGORY_INFO[category].monthly) return ready.length === 1 ? "1 lista" : `${ready.length} listas`;
  return `${new Set(ready.map((d) => d.periodMonth)).size} de 12 meses`;
}

export default async function DocumentsPage() {
  const { user, profile } = await requireProfile();
  const documents = await listDocuments(getDb(), user.id);
  const active = activeCategories(profile);
  const shown = CATEGORIES.filter((c) => active.includes(c) || documents.some((d) => d.category === c));
  const { estimate, pending } = summarize(profile, documents);

  return (
    <div className="column column-wide">
      <h1>Tus facturas <span className="soft">de 2026.</span></h1>
      <p className="lead">Subilas en PDF o en foto. Si tienen código QR, los datos se completan solos.</p>

      {profile.paysRent && profile.ownsProperty && (
        <p className="notice">El 40% del alquiler solo se puede restar si no sos dueño de ningún inmueble. Por eso no te lo pedimos. <Link href="/preguntas">Cambiar mis respuestas</Link></p>
      )}
      {shown.length === 0 && (
        <div className="card stack">
          <h2>No hay nada para subir.</h2>
          <p className="muted">Con lo que contestaste, ninguno de los cuatro gastos que manejamos te corresponde.</p>
          <Link className="btn btn-light" href="/preguntas">Cambiar mis respuestas</Link>
        </div>
      )}

      {shown.map((category) => {
        const info = CATEGORY_INFO[category];
        const docs = documents.filter((d) => d.category === category).sort((a, b) => (a.periodMonth ?? 99) - (b.periodMonth ?? 99));
        return (
          <section className="card stack" key={category} aria-labelledby={`h-${category}`}>
            <header className="card-head">
              <h2 id={`h-${category}`}>{info.name}</h2>
              <span className="mono muted">{progressText(category, docs)}</span>
            </header>
            {active.includes(category) ? (
              <p className="muted">{info.ask} {info.hint}</p>
            ) : (
              <p className="notice">Con tus respuestas actuales este gasto no suma. <Link href="/preguntas">Cambiarlas</Link></p>
            )}
            {docs.length > 0 && <ul className="docs">{docs.map((d) => <DocumentRow doc={d} key={d.id} />)}</ul>}
            {active.includes(category) && (
              <div className="actions">
                {kindsOf(category).length ? (
                  kindsOf(category).map((k) => <Uploader key={k} category={category} kind={k} label={KIND_INFO[k].upload} describedBy={info.name} />)
                ) : (
                  <Uploader category={category} label="Subir facturas" describedBy={info.name} />
                )}
                <form action={addByHand}>
                  <input type="hidden" name="category" value={category} />
                  <SubmitButton className="link">Cargar a mano</SubmitButton>
                </form>
              </div>
            )}
          </section>
        );
      })}

      {documents.length > 0 && (
        <aside className="panel result-strip">
          <div>
            <p>Hasta acá, pagarías unos</p>
            <p className="figure"><span className="hl">{money(estimate.saving)}</span></p>
            <p>menos por año.{pending > 0 && ` Te ${pending === 1 ? "queda 1 factura" : `quedan ${pending} facturas`} por revisar.`}</p>
          </div>
          <Link className="btn btn-dark" href="/resultado">Ver la cuenta</Link>
        </aside>
      )}
    </div>
  );
}
