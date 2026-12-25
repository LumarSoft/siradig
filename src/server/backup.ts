import "server-only";
import { strToU8, Zip, ZipPassThrough } from "fflate";
import { CATEGORY_INFO, KIND_INFO, MONTHS } from "@/lib/categories";
import { dateText } from "@/lib/format";
import { formatReceiptNumber, RECEIPT_TYPES } from "@/lib/receipt";
import { formatTaxId } from "@/lib/tax-id";
import type { Db } from "./db";
import { getFile, listDocuments, type DocumentView } from "./documents";

const EXTENSIONS: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

const number = (d: DocumentView) => (d.pointOfSale && d.receiptNumber ? formatReceiptNumber(d.pointOfSale, d.receiptNumber) : "");

/** Name of each file inside the zip: alquiler/03-marzo-20123456786-00003-00001284.pdf */
function filePaths(docs: DocumentView[]) {
  const used = new Map<string, number>();
  return new Map(
    docs.filter((d) => d.fileType).map((d) => {
      const month = `${String(d.periodMonth).padStart(2, "0")}-${MONTHS[d.periodMonth! - 1]}`;
      const base = [`${CATEGORY_INFO[d.category].slug}/${month}`, d.issuerCuit, number(d)].filter(Boolean).join("-");
      const times = (used.get(base) ?? 0) + 1;
      used.set(base, times);
      return [d.id, `${base}${times > 1 ? `-${times}` : ""}.${EXTENSIONS[d.fileType!]}`];
    }),
  );
}

/** Opens in Excel and Sheets with the Argentine settings: semicolons, and a comma for the cents. */
function summaryCsv(docs: DocumentView[], paths: Map<string, string>) {
  const rows = docs.map((d) => [
    CATEGORY_INFO[d.category].name,
    d.kind ? KIND_INFO[d.kind].name : "",
    MONTHS[d.periodMonth! - 1],
    formatTaxId(d.issuerCuit!),
    d.receiptType ? (RECEIPT_TYPES[d.receiptType] ?? `Código ${d.receiptType}`) : "",
    number(d),
    dateText(d.issueDate!),
    d.amount!.toFixed(2).replace(".", ","),
    d.loaded === "yes" ? "Sí" : "No",
    paths.get(d.id) ?? "",
  ]);
  const header = ["Gasto", "Detalle", "Mes", "CUIT o CUIL", "Tipo", "Número", "Fecha", "Monto", "Cargada en SiRADIG", "Archivo"];
  return `\ufeff${[header, ...rows].map((r) => r.join(";")).join("\r\n")}\r\n`;
}

/** A zip with the summary and every invoice that counts. Files are read one at a time. */
export async function createBackup(db: Db, userId: string, key: Buffer): Promise<ReadableStream<Uint8Array>> {
  const docs = (await listDocuments(db, userId)).filter((d) => d.status === "ready");
  const paths = filePaths(docs);
  const pending = [...paths];
  let zip: Zip;
  const add = (name: string, bytes: Uint8Array) => {
    // Stored as they are: PDF and photos are already compressed.
    const entry = new ZipPassThrough(name);
    zip.add(entry);
    entry.push(bytes, true);
  };
  return new ReadableStream({
    start(controller) {
      zip = new Zip((error, chunk, final) => {
        if (error) return controller.error(error);
        controller.enqueue(chunk);
        if (final) controller.close();
      });
      add("resumen.csv", strToU8(summaryCsv(docs, paths)));
    },
    async pull() {
      const next = pending.shift();
      if (!next) return zip.end();
      const [id, path] = next;
      const file = await getFile(db, userId, id, key);
      if (file) add(path, file.bytes);
    },
    cancel() {
      zip.terminate();
    },
  });
}
