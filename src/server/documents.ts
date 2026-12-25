import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, count, eq, inArray } from "drizzle-orm";
import type { Category, Kind } from "@/lib/categories";
import type { Loaded } from "@/lib/guide";
import { formatReceiptNumber } from "@/lib/receipt";
import { assess, defaultPeriodMonth, type Assessment } from "@/lib/review";
import { decrypt, encrypt, sha256 } from "./crypto";
import type { Db } from "./db";
import { detectFileType, readReceipt } from "./read-file";
import { documentFiles, documents, profiles, type DocumentRow } from "./schema";

/** Kept under the 4.5 MB request limit of common serverless hosts. */
export const MAX_FILE_BYTES = 4 * 1024 * 1024;
export const MAX_DOCUMENTS = 200;

export type DocumentView = Omit<DocumentRow, "userId" | "receiverDocType" | "receiverDoc" | "confirmedAt" | "loadedAs"> &
  Assessment & { loaded: Loaded };

export type UploadError = "too-big" | "bad-type" | "too-many";

/** Fields the person can type or correct. */
export type DocumentInput = Pick<
  DocumentRow,
  "category" | "kind" | "issuerCuit" | "receiptType" | "pointOfSale" | "receiptNumber" | "issueDate" | "periodMonth" | "amount"
>;

/** What the QR says. The category and the month are always the person's call. */
const PRINTED = ["issuerCuit", "receiptType", "pointOfSale", "receiptNumber", "issueDate", "amount"] as const;

const receiptKey = (d: DocumentRow) =>
  d.issuerCuit && d.receiptType && d.pointOfSale && d.receiptNumber
    ? `${d.issuerCuit}/${d.receiptType}/${formatReceiptNumber(d.pointOfSale, d.receiptNumber)}`
    : null;

/** Everything that ends up written in SiRADIG. */
const fingerprint = (d: DocumentRow) =>
  sha256([d.category, d.kind, d.issuerCuit, d.receiptType, d.pointOfSale, d.receiptNumber, d.issueDate, d.periodMonth, d.amount].join("|"));

const loadedState = (d: DocumentRow): Loaded => (!d.loadedAs ? "no" : d.loadedAs === fingerprint(d) ? "yes" : "changed");

// Every function takes the owner's id and filters by it: that is the access check.
const owned = (userId: string, id: string) => and(eq(documents.userId, userId), eq(documents.id, id));
const isUuid = (id: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);

export async function listDocuments(db: Db, userId: string): Promise<DocumentView[]> {
  const [rows, [profile]] = await Promise.all([
    db.select().from(documents).where(eq(documents.userId, userId)).orderBy(asc(documents.createdAt), asc(documents.id)),
    db.select({ cuil: profiles.cuil }).from(profiles).where(eq(profiles.userId, userId)),
  ]);
  const seen = new Set<string>();
  return rows.map((row) => {
    const key = receiptKey(row);
    const isDuplicate = key !== null && seen.has(key);
    if (key) seen.add(key);
    const { userId: _, loadedAs: __, receiverDoc, receiverDocType, confirmedAt, ...visible } = row;
    void [_, __]; // internal data and the receiver's document stay on the server
    return {
      ...visible,
      loaded: loadedState(row),
      ...assess({ ...visible, receiverDoc, receiverDocType, confirmed: confirmedAt !== null }, { cuil: profile?.cuil ?? null, isDuplicate }),
    };
  });
}

export async function getDocument(db: Db, userId: string, id: string) {
  // Goes through the list because duplicates depend on the other documents.
  return (await listDocuments(db, userId)).find((d) => d.id === id) ?? null;
}

async function hasRoom(db: Db, userId: string) {
  const [{ total }] = await db.select({ total: count() }).from(documents).where(eq(documents.userId, userId));
  return total < MAX_DOCUMENTS;
}

export async function createFromFile(
  db: Db,
  userId: string,
  file: { bytes: Buffer; name: string; category: Category; kind?: Kind | null },
  key: Buffer,
): Promise<{ id: string; read: boolean } | { error: UploadError }> {
  if (file.bytes.length > MAX_FILE_BYTES) return { error: "too-big" };
  const type = detectFileType(file.bytes);
  if (!type) return { error: "bad-type" };
  if (!(await hasRoom(db, userId))) return { error: "too-many" };

  const receipt = await readReceipt(file.bytes, type);
  const id = await db.transaction(async (tx) => {
    const id = randomUUID();
    await tx.insert(documents).values({
      id,
      userId,
      category: file.category,
      kind: file.kind ?? null,
      source: receipt ? "qr" : "manual",
      ...receipt,
      periodMonth: defaultPeriodMonth(receipt?.issueDate ?? null),
      fileName: file.name.replace(/[\u0000-\u001f\u007f]/g, "").slice(-120) || "archivo",
      fileType: type,
    });
    await tx.insert(documentFiles).values({ documentId: id, content: encrypt(file.bytes, key, id) });
    return id;
  });
  return { id, read: receipt !== null };
}

/** An expense typed by hand, without a file. */
export async function createByHand(db: Db, userId: string, category: Category) {
  if (!(await hasRoom(db, userId))) return null;
  const id = randomUUID();
  await db.insert(documents).values({ id, userId, category, source: "manual" });
  return id;
}

/** Saves corrections and records that the person looked at them. */
export async function saveDocument(db: Db, userId: string, id: string, input: DocumentInput) {
  if (!isUuid(id)) return null;
  const [before] = await db.select().from(documents).where(owned(userId, id));
  if (!before) return null;
  const corrected = PRINTED.some((field) => before[field] !== input[field]);
  await db
    .update(documents)
    .set({ ...input, source: before.source === "qr" && corrected ? "qr-edited" : before.source, confirmedAt: new Date() })
    .where(owned(userId, id));
  return getDocument(db, userId, id);
}

/** Records that the person copied these to SiRADIG, or that they did not after all. */
export async function markLoaded(db: Db, userId: string, ids: string[], loaded: boolean) {
  const mine = and(eq(documents.userId, userId), inArray(documents.id, ids.filter(isUuid)));
  for (const row of await db.select().from(documents).where(mine))
    await db.update(documents).set({ loadedAs: loaded ? fingerprint(row) : null }).where(owned(userId, row.id));
}

export async function deleteDocument(db: Db, userId: string, id: string) {
  if (isUuid(id)) await db.delete(documents).where(owned(userId, id));
}

export async function getFile(db: Db, userId: string, id: string, key: Buffer) {
  if (!isUuid(id)) return null;
  const [row] = await db
    .select({ content: documentFiles.content, type: documents.fileType })
    .from(documentFiles)
    .innerJoin(documents, eq(documents.id, documentFiles.documentId))
    .where(owned(userId, id));
  return row?.type ? { bytes: decrypt(row.content, key, id), type: row.type } : null;
}
