import { z } from "zod";
import { isValidTaxId, onlyDigits } from "./tax-id";

/** Data printed in the mandatory QR of an ARCA electronic invoice. */
export type Receipt = {
  issuerCuit: string;
  receiptType: number;
  pointOfSale: number;
  receiptNumber: number;
  issueDate: string;
  amount: number;
  currency: string;
  receiverDocType: number | null;
  receiverDoc: string | null;
};

// Some billing systems write the numbers as strings, so everything is coerced.
const positive = z.coerce.number().int().positive();
const payload = z.object({
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}/).transform((v) => v.slice(0, 10)),
  cuit: z.coerce.string().transform(onlyDigits).refine(isValidTaxId),
  ptoVta: positive.max(99999),
  tipoCmp: positive.max(999),
  nroCmp: positive.max(99999999),
  importe: z.coerce.number().nonnegative().max(1e11),
  moneda: z.string().default("PES"),
  ctz: z.coerce.number().positive().default(1),
  tipoDocRec: z.coerce.number().int().nullish(),
  nroDocRec: z.coerce.string().nullish(),
});

const isRealDate = (iso: string) => {
  const date = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso);
};

/**
 * Reads the text of a QR code. Returns null when it is not an ARCA invoice.
 * Spec: https://www.arca.gob.ar/fe/qr/documentos/QRespecificaciones.pdf
 */
export function parseReceiptQr(text: string): Receipt | null {
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    return null;
  }
  const trusted = /^(www\.)?(afip|arca)\.gob\.ar$/.test(url.hostname) && url.pathname.startsWith("/fe/qr");
  // URLSearchParams turns "+" into a space, which is a valid Base64 character.
  const encoded = url.searchParams.get("p")?.replace(/ /g, "+");
  if (!trusted || !encoded) return null;

  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(encoded.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))));
  } catch {
    return null;
  }
  const parsed = payload.safeParse(json);
  if (!parsed.success || !isRealDate(parsed.data.fecha)) return null;

  const d = parsed.data;
  const receiver = d.nroDocRec ? onlyDigits(d.nroDocRec) : "";
  return {
    issuerCuit: d.cuit,
    receiptType: d.tipoCmp,
    pointOfSale: d.ptoVta,
    receiptNumber: d.nroCmp,
    issueDate: d.fecha,
    amount: Math.round(d.importe * d.ctz * 100) / 100,
    currency: d.moneda,
    receiverDocType: d.tipoDocRec ?? null,
    receiverDoc: Number(receiver) > 0 ? receiver : null,
  };
}

/** Usual receipt types, with ARCA's own codes. */
export const RECEIPT_TYPES: Record<number, string> = {
  1: "Factura A", 2: "Nota de débito A", 3: "Nota de crédito A", 4: "Recibo A",
  6: "Factura B", 7: "Nota de débito B", 8: "Nota de crédito B", 9: "Recibo B", 10: "Nota de venta al contado B",
  11: "Factura C", 12: "Nota de débito C", 13: "Nota de crédito C", 15: "Recibo C", 16: "Nota de venta al contado C",
  40: "Otro comprobante B (RG 1415)", 41: "Otro comprobante C (RG 1415)", 82: "Tique-factura B",
  51: "Factura M", 53: "Nota de crédito M",
  201: "Factura de crédito A", 203: "Nota de crédito A (FCE)",
  206: "Factura de crédito B", 208: "Nota de crédito B (FCE)",
  211: "Factura de crédito C", 213: "Nota de crédito C (FCE)",
};

export const isCreditNote = (type: number | null) => type !== null && [3, 8, 13, 53, 203, 208, 213].includes(type);

export const formatReceiptNumber = (pointOfSale: number, number: number) =>
  `${String(pointOfSale).padStart(5, "0")}-${String(number).padStart(8, "0")}`;
