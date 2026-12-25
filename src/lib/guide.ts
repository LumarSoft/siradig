import { TABLES } from "./calc";
import { CATEGORY_INFO, KIND_INFO, MONTHS, type Category, type Kind } from "./categories";
import { dateText, exactMoney } from "./format";
import { RECEIPT_TYPES } from "./receipt";
import type { Status } from "./review";

/**
 * What to type in SiRADIG, in the order and with the names its screens use.
 * Source: "SiRADIG trabajador - Manual del usuario", version 1.20 (June 2026)
 * https://arca.gob.ar/572web/documentos/ManualSiRADIG.pdf
 */

/** no: not copied yet. yes: copied as it is now. changed: copied, and edited afterwards. */
export type Loaded = "no" | "yes" | "changed";

export type GuideDocument = {
  id: string;
  category: Category;
  kind: Kind | null;
  status: Status;
  issuerCuit: string | null;
  receiptType: number | null;
  pointOfSale: number | null;
  receiptNumber: number | null;
  issueDate: string | null;
  periodMonth: number | null;
  amount: number | null;
  loaded: Loaded;
};

/**
 * copy  text to paste
 * pick  option to choose from a list
 * own   only the person knows it, or only they can declare it
 */
export type Field = { label: string; kind: "copy" | "pick" | "own"; value: string; note?: string };
/** `title` says what to press, or in which part of the form the fields are. */
export type Block = { title: string; fields: Field[] };

/** The smallest thing that can be ticked off: a month, or a whole record in education. */
export type Step = {
  key: string;
  title: string;
  amount: number;
  loaded: Loaded;
  documentIds: string[];
  /** What to do in SiRADIG when it was already there with other data. */
  fix?: string;
  /** Why it cannot be loaded yet. */
  blocked?: string;
  blocks: Block[];
};

/** Everything that goes under one CUIT. */
export type Issuer = {
  cuit: string;
  done: number;
  /** What SiRADIG should add up, counting only what is marked as loaded. */
  expected: number;
  header: Field[];
  /** Months to add before the receipts. Equal consecutive months go together. */
  months: Block[];
  steps: Step[];
};

export type Guide = {
  category: Category;
  /** Links to follow inside SiRADIG. */
  path: string[];
  issuers: Issuer[];
  total: number;
  done: number;
};

const PATHS: Record<Category, string[]> = {
  rent: [
    "Alquiler de inmuebles destinados a casa habitación",
    "Beneficios para Locatarios (Inquilinos)",
    "Beneficio 40% - Inquilinos no propietarios",
  ],
  health: ["Cuotas Médico-Asistenciales"],
  education: ["Gastos de Educación"],
  domestic: ["Deducción del personal doméstico"],
};

const EXPENSE_TYPES: Partial<Record<Kind, string>> = {
  services: "Servicios con fines educativos",
  tools: "Herramientas educativas",
};

const capital = (text: string) => text[0].toUpperCase() + text.slice(1);
const monthName = (month: number) => capital(MONTHS[month - 1]);
const total = (docs: GuideDocument[]) => Math.round(docs.reduce((sum, d) => sum + (d.amount ?? 0), 0) * 100) / 100;

/** SiRADIG shows amounts as 1235.00: no thousands separator and a point for the cents. */
export const plainAmount = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(2));

const copy = (label: string, value: string, note?: string): Field => ({ label, kind: "copy", value, note });
const pick = (label: string, value: string): Field => ({ label, kind: "pick", value });
const own = (label: string, value: string): Field => ({ label, kind: "own", value });
const amountField = (label: string, value: number) => copy(label, plainAmount(value), exactMoney(value));
const orLook = (label: string, value: string | null) => (value ? copy(label, value) : own(label, "Miralo en la factura"));

function groupBy<T, K>(items: T[], keyOf: (item: T) => K): [K, T[]][] {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return [...groups];
}

function loadedState(docs: GuideDocument[]): Loaded {
  if (docs.every((d) => d.loaded === "yes")) return "yes";
  return docs.every((d) => d.loaded === "no") ? "no" : "changed";
}

function receiptBlock(doc: GuideDocument, title: string): Block {
  const type = doc.receiptType === null ? null : (RECEIPT_TYPES[doc.receiptType] ?? null);
  return {
    title,
    fields: [
      copy("Fecha", dateText(doc.issueDate!)),
      type ? pick("Tipo", type) : own("Tipo", "Miralo en la factura"),
      orLook("Número, primera parte", doc.pointOfSale ? String(doc.pointOfSale).padStart(5, "0") : null),
      orLook("Número, segunda parte", doc.receiptNumber ? String(doc.receiptNumber).padStart(8, "0") : null),
      amountField("Monto", doc.amount!),
    ],
  };
}

/** Consecutive months with the same amount are added in one go. */
export function monthBlocks(months: { month: number; amount: number }[], label: string): Block[] {
  const runs: { from: number; to: number; amount: number }[] = [];
  for (const { month, amount } of months) {
    const last = runs.at(-1);
    if (last && last.to === month - 1 && last.amount === amount) last.to = month;
    else runs.push({ from: month, to: month, amount });
  }
  return runs.map(({ from, to, amount }) =>
    from === to
      ? { title: "Apretá «Agregar Mes Individual»", fields: [pick("Mes", monthName(from)), amountField(label, amount)] }
      : {
          title: "Apretá «Agregar Rango de Meses»",
          fields: [pick("Mes Desde", monthName(from)), pick("Mes Hasta", monthName(to)), amountField("Monto Mensual", amount)],
        },
  );
}

type Draft = Omit<Issuer, "done" | "expected">;

/** Rent and health plan: one record per issuer, with its months and then their receipts. */
function monthlyIssuer(cuit: string, docs: GuideDocument[], header: Field[], label: string): Draft {
  const steps = groupBy(docs, (d) => d.periodMonth!).map(([month, inMonth]): Step => {
    const loaded = loadedState(inMonth);
    const amount = total(inMonth);
    const receipts = inMonth.map((d) => receiptBlock(d, `En la fila de ${MONTHS[month - 1]}, apretá «Agregar Comprobante»`));
    return {
      key: `${cuit}-${month}`,
      title: monthName(month),
      amount,
      loaded,
      documentIds: inMonth.map((d) => d.id),
      blocks: loaded === "changed" ? [...monthBlocks([{ month, amount }], label), ...receipts] : receipts,
      fix: loaded === "changed" ? "Este mes cambió después de que lo cargaste. En SiRADIG, borralo de «Detalle Mensual» con la cruz y agregalo de nuevo." : undefined,
    };
  });
  // Once something is loaded, only the rest may still need its month.
  const fresh = docs.filter((d) => steps.find((s) => s.documentIds.includes(d.id))!.loaded === "no");
  return {
    cuit,
    header,
    months: monthBlocks(groupBy(fresh, (d) => d.periodMonth!).map(([month, items]) => ({ month, amount: total(items) })), label),
    steps,
  };
}

/** Education: SiRADIG wants a separate record per issuer, kind of expense, month and child. */
function educationIssuer(cuit: string, docs: GuideDocument[]): Draft {
  const steps = groupBy(docs, (d) => `${d.periodMonth}-${d.kind}`).map(([key, group]): Step => {
    const { periodMonth, kind } = group[0];
    const loaded = loadedState(group);
    return {
      key: `${cuit}-${key}`,
      title: `${monthName(periodMonth!)}, ${KIND_INFO[kind!].name.toLowerCase()}`,
      amount: total(group),
      loaded,
      documentIds: group.map((d) => d.id),
      fix: loaded === "changed" ? "Este gasto cambió después de que lo cargaste. En SiRADIG, abrí ese registro y corregilo." : undefined,
      blocks: [
        {
          title: "En «Entidad Proveedora»",
          fields: [copy("CUIT", cuit), pick("Tipo de Gasto", EXPENSE_TYPES[kind!]!), pick("Período", monthName(periodMonth!))],
        },
        {
          title: "Apretá «Seleccionar Familiar»",
          fields: [
            own("Hijo o hija", group.length > 1 ? "Elegilo de tu lista. Si son de hijos distintos, hacé un registro por cada uno" : "Elegilo de tu lista"),
            own("¿Qué porcentaje de deducción le corresponde?", "El que te toque a vos por ese hijo"),
          ],
        },
        ...group.map((d) => receiptBlock(d, "Apretá «Alta de Comprobante»")),
      ],
    };
  });
  return { cuit, header: [], months: [], steps };
}

/** Domestic work: one record per worker, and both payments of each month in the same window. */
function domesticIssuer(cuit: string, docs: GuideDocument[]): Draft {
  const steps = groupBy(docs, (d) => d.periodMonth!).map(([month, inMonth]): Step => {
    const loaded = loadedState(inMonth);
    const payment = (kind: Kind, title: string): Block | null => {
      const paid = inMonth.filter((d) => d.kind === kind);
      if (!paid.length) return null;
      const lastDate = paid.map((d) => d.issueDate!).sort().at(-1)!;
      return {
        title,
        fields: [
          { ...amountField("Monto", total(paid)), ...(paid.length > 1 && { note: `${exactMoney(total(paid))}, la suma de ${paid.length} pagos` }) },
          { ...copy("Fecha de Pago", dateText(lastDate)), ...(paid.length > 1 && { note: "la del último pago" }) },
        ],
      };
    };
    const contribution = payment("contribution", "En «Contribución»");
    const salary = payment("salary", "En «Retribución»");
    const blocks = [{ title: "Apretá «Agregar Detalle de Pagos»", fields: [pick("Mes", monthName(month))] }, contribution, salary].filter((b) => b !== null);
    return {
      key: `${cuit}-${month}`,
      title: monthName(month),
      amount: total(inMonth),
      loaded,
      documentIds: inMonth.map((d) => d.id),
      blocks,
      fix: loaded === "changed" ? "Este mes cambió después de que lo cargaste. En SiRADIG, editalo con el lápiz." : undefined,
      blocked: !contribution
        ? "Falta el pago de aportes de este mes, y SiRADIG pide las dos cosas."
        : !salary
          ? "Falta el recibo de sueldo de este mes, y SiRADIG pide las dos cosas."
          : undefined,
    };
  });
  return { cuit, header: [copy("CUIT/CUIL", cuit)], months: [], steps };
}

const RENT_HEADER: Field[] = [
  own("Locador Adicional", "SÍ, solo si en el contrato figura más de un dueño"),
  own("¿Intervino una inmobiliaria?", "Lo dice tu contrato. Si intervino, te pide su CUIT"),
  own("Vigencia del Contrato", "Las fechas desde y hasta de tu contrato"),
  own("Declaro que […] no resulto ser titular de ningún inmueble", "Lo tildás vos, y solo si es verdad: es tu declaración ante ARCA"),
];

/** Only counts what is ready: the rest still needs the person. */
export function buildGuide(category: Category, documents: GuideDocument[]): Guide {
  const ready = documents
    .filter((d) => d.category === category && d.status === "ready")
    .sort((a, b) => a.periodMonth! - b.periodMonth! || a.issueDate!.localeCompare(b.issueDate!));

  const build = (cuit: string, docs: GuideDocument[]): Draft => {
    if (category === "rent") return monthlyIssuer(cuit, docs, [copy("CUIT", cuit), ...RENT_HEADER], "Monto Alquiler");
    if (category === "health") return monthlyIssuer(cuit, docs, [copy("CUIT", cuit)], "Monto");
    return category === "education" ? educationIssuer(cuit, docs) : domesticIssuer(cuit, docs);
  };
  const issuers = groupBy(ready, (d) => d.issuerCuit!).map(([cuit, docs]): Issuer => {
    const draft = build(cuit, docs);
    const loaded = draft.steps.filter((s) => s.loaded === "yes" && !s.blocked);
    const amount = loaded.reduce((sum, s) => sum + s.amount, 0);
    // For rent, SiRADIG shows 40% of each month as "Monto Tope".
    return { ...draft, done: loaded.length, expected: category === "rent" ? amount * TABLES.caps.rentRate : amount };
  });

  return {
    category,
    path: PATHS[category],
    issuers,
    total: issuers.reduce((sum, i) => sum + i.steps.length, 0),
    done: issuers.reduce((sum, i) => sum + i.done, 0),
  };
}

export const categoryFromSlug = (slug: string) =>
  (Object.keys(CATEGORY_INFO) as Category[]).find((c) => CATEGORY_INFO[c].slug === slug) ?? null;
