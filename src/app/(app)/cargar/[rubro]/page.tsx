import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Blocks, Fields } from "@/components/fields";
import { StepList } from "@/components/step-list";
import { CATEGORY_INFO, type Category } from "@/lib/categories";
import { buildGuide, categoryFromSlug, type Issuer } from "@/lib/guide";
import { activeCategories } from "@/lib/summary";
import { formatTaxId } from "@/lib/tax-id";
import { getDb } from "@/server/db";
import { listDocuments } from "@/server/documents";
import { requireProfile } from "@/server/session";

type Props = { params: Promise<{ rubro: string }> };

type Texts = {
  /** Something to know before starting. */
  before: string;
  /** Title of the steps. */
  steps: string;
  /** Last thing to press for each step, before ticking it off. */
  finish: string;
  /** Last thing to press for the whole record. */
  save?: string;
};

const SAVE = "Cuando termines, apretá «Guardar» en SiRADIG: hasta ese momento no queda nada. Si tenés que cortar antes, guardá y fijate que el registro haya quedado en la lista.";
const TEXTS: Record<Category, Texts> = {
  rent: {
    before: "El monto que va es el alquiler completo. SiRADIG calcula solo el 40% y lo muestra como «Monto Tope».",
    steps: "Cargá las facturas",
    finish: "Apretá «Agregar» en SiRADIG.",
    save: SAVE,
  },
  health: {
    before: "Va solo lo que pagaste de tu bolsillo. Lo que te descuentan del sueldo para la obra social ya está contado.",
    steps: "Cargá las facturas",
    finish: "Apretá «Agregar» en SiRADIG.",
    save: SAVE,
  },
  education: {
    before: "Antes de empezar, fijate en «1 - Detalles de las cargas de familia» que figure tu hijo o hija. Si tiene entre 18 y 24 años, se agrega al elegir el familiar.",
    steps: "Hacé un registro por cada gasto",
    finish: "Apretá «Agregar» y después «Guardar» en SiRADIG.",
  },
  domestic: {
    before: "En SiRADIG, cada mes lleva el sueldo y los aportes en la misma ventana.",
    steps: "Cargá cada mes",
    finish: "Apretá «Agregar» en SiRADIG.",
    save: SAVE,
  },
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const category = categoryFromSlug((await params).rubro);
  return { title: category ? `Cargar ${CATEGORY_INFO[category].name.toLowerCase()}` : "Cargar" };
}

function Record({ issuer, category, title }: { issuer: Issuer; category: Category; title: string | null }) {
  const texts = TEXTS[category];
  const started = issuer.steps.some((s) => s.loaded !== "no");
  // Only the parts this expense has, numbered in order.
  const parts: { title: string; body: React.ReactNode }[] = [];
  if (issuer.header.length) parts.push({ title: "Completá los datos de arriba", body: <Fields fields={issuer.header} /> });
  if (issuer.months.length)
    parts.push({
      title: started ? "Agregá los meses que falten" : "Agregá los meses",
      body: (
        <>
          {started && <p className="muted">Solo si todavía no figuran en «Detalle Mensual».</p>}
          <Blocks blocks={issuer.months} />
        </>
      ),
    });
  parts.push({ title: texts.steps, body: <StepList steps={issuer.steps} finish={texts.finish} /> });
  if (texts.save) parts.push({ title: "Guardá", body: <p className="muted">{texts.save}</p> });

  return (
    <section className="card stack stack-lg" aria-label={title ?? undefined}>
      {title && (
        <header className="card-head">
          <h2>{title}</h2>
          <span className="mono muted">{issuer.done} de {issuer.steps.length}</span>
        </header>
      )}
      {parts.map((part, i) => (
        <div className="stack part" key={part.title}>
          <h3>{parts.length > 1 && <span>{i + 1}</span>}{part.title}</h3>
          {part.body}
        </div>
      ))}
    </section>
  );
}

export default async function LoadCategoryPage({ params }: Props) {
  const { user, profile } = await requireProfile();
  const category = categoryFromSlug((await params).rubro) ?? notFound();
  const active = activeCategories(profile);
  const documents = await listDocuments(getDb(), user.id);
  const guides = active.map((c) => buildGuide(c, documents)).filter((g) => g.total > 0);
  const at = guides.findIndex((g) => g.category === category);
  if (at < 0) notFound();
  const guide = guides[at];
  const next = guides[at + 1];
  const several = guide.issuers.length > 1;

  return (
    <div className="column column-wide">
      <Link className="back" href="/cargar">← Cargar en SiRADIG</Link>
      <h1>{CATEGORY_INFO[category].name} <span className="soft">en SiRADIG.</span></h1>

      <section className="panel where">
        <p>En <b>3 - Deducciones y desgravaciones</b>, apretá <b>Agregar Deducciones y desgravaciones</b> y seguí:</p>
        <ol>{guide.path.map((step) => <li key={step}>{step}</li>)}</ol>
      </section>
      <div className="notice stack">
        <p>{TEXTS[category].before}</p>
        <p>Los casilleros rayados se completan solos. Después de pegar un monto, mirá que haya quedado igual.</p>
      </div>
      {several && category !== "education" && <p className="lead">Tus facturas son de {guide.issuers.length} emisores distintos: hacé un registro por cada uno.</p>}

      {guide.issuers.map((issuer) => (
        <Record key={issuer.cuit} issuer={issuer} category={category} title={several ? formatTaxId(issuer.cuit) : null} />
      ))}

      <div className="actions">
        {next ? (
          <Link className="btn btn-dark" href={`/cargar/${CATEGORY_INFO[next.category].slug}`}>Seguir con {CATEGORY_INFO[next.category].name.toLowerCase()}</Link>
        ) : (
          <Link className="btn btn-dark" href="/cargar/control">Ir al control</Link>
        )}
      </div>
    </div>
  );
}
