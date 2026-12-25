import { isKindOf, kindsOf, MONTHS, type Category, type Kind } from "./categories";
import { isCreditNote } from "./receipt";
import { isValidTaxId } from "./tax-id";

/**
 * ready    counts towards the estimate
 * review   the person has to complete or confirm something
 * excluded does not count, whatever the person confirms
 */
export type Status = "ready" | "review" | "excluded";

export type Reviewable = {
  category: Category;
  kind: Kind | null;
  issuerCuit: string | null;
  receiptType: number | null;
  issueDate: string | null;
  periodMonth: number | null;
  amount: number | null;
  currency: string | null;
  receiverDocType: number | null;
  receiverDoc: string | null;
  confirmed: boolean;
};

export type Assessment = { status: Status; issues: string[]; canConfirm: boolean };

const PERIOD = 2026;
const LOCAL_CURRENCY = "PES";
const FINAL_CONSUMER = 99;

/** Invoices for one month are often issued in the previous or the next one. */
const EARLIEST = `${PERIOD - 1}-12-01`;
const LATEST = `${PERIOD + 1}-01-31`;

/** Month the expense belongs to, when the issue date alone settles it. */
export function defaultPeriodMonth(issueDate: string | null) {
  return issueDate?.startsWith(`${PERIOD}-`) ? Number(issueDate.slice(5, 7)) : null;
}

function belongsTo(doc: Reviewable, cuil: string) {
  const receiver = doc.receiverDoc;
  if (!receiver) return true;
  return receiver.length === 11 ? receiver === cuil : Number(receiver) === Number(cuil.slice(2, 10));
}

export function assess(doc: Reviewable, context: { cuil: string | null; isDuplicate: boolean }): Assessment {
  const excluded = (issue: string): Assessment => ({ status: "excluded", issues: [issue], canConfirm: false });
  if (context.isDuplicate) return excluded("Ya subiste esta misma factura.");
  if (isCreditNote(doc.receiptType))
    return excluded("Es una nota de crédito: resta en vez de sumar. Descontala a mano del monto de la factura original.");
  if (doc.issueDate && (doc.issueDate < EARLIEST || doc.issueDate > LATEST))
    return excluded(`La fecha no corresponde al período ${PERIOD}.`);

  const missing: string[] = [];
  if (!doc.issuerCuit || !isValidTaxId(doc.issuerCuit)) missing.push(doc.category === "domestic" ? "el CUIL" : "el CUIT");
  if (!doc.issueDate) missing.push("la fecha");
  if (!doc.amount) missing.push("el monto");
  if (!doc.periodMonth) missing.push("el mes al que corresponde");
  if (kindsOf(doc.category).length && !isKindOf(doc.category, doc.kind))
    missing.push(doc.category === "domestic" ? "si es sueldo o aportes" : "si es cuota o útiles");
  if (missing.length) return { status: "review", issues: [`Falta ${listOf(missing)}.`], canConfirm: false };

  const issues: string[] = [];
  if (doc.currency && doc.currency !== LOCAL_CURRENCY)
    issues.push("Está en otra moneda. Pasamos el monto a pesos con la cotización de la factura: fijate que esté bien.");
  if (doc.category === "health" && !/^3[034]/.test(doc.issuerCuit!))
    issues.push("SiRADIG solo acepta prepagas con CUIT de empresa, y este es de una persona. Fijate si va en otro rubro.");
  if (doc.receiverDocType === FINAL_CONSUMER || (doc.receiverDocType !== null && !doc.receiverDoc))
    issues.push("La factura no dice a nombre de quién está.");
  else if (context.cuil && !belongsTo(doc, context.cuil))
    issues.push("Está a nombre de otra persona. Fijate si te corresponde.");
  if (defaultPeriodMonth(doc.issueDate) !== doc.periodMonth)
    issues.push(`La fecha es de otro mes. Confirmá que corresponde a ${MONTHS[doc.periodMonth! - 1]} de ${PERIOD}.`);

  const settled = doc.confirmed || issues.length === 0;
  return { status: settled ? "ready" : "review", issues: settled ? [] : issues, canConfirm: true };
}

function listOf(items: string[]) {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} y ${items.at(-1)}`;
}
