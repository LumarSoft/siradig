import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { removeDocument } from "@/app/actions";
import { DocumentForm } from "@/components/document-form";
import { SubmitButton } from "@/components/submit-button";
import { CATEGORY_INFO, MONTHS } from "@/lib/categories";
import { amountText } from "@/lib/format";
import { formatTaxId } from "@/lib/tax-id";
import { getDb } from "@/server/db";
import { getDocument } from "@/server/documents";
import { requireProfile } from "@/server/session";

export const metadata: Metadata = { title: "Revisar" };

export default async function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireProfile();
  const doc = (await getDocument(getDb(), user.id, (await params).id)) ?? notFound();
  const fileUrl = `/api/documentos/${doc.id}/archivo`;
  const month = doc.periodMonth ? MONTHS[doc.periodMonth - 1] : null;
  return (
    <div className="column">
      <Link className="back" href="/facturas">← Tus facturas</Link>
      <h1>{CATEGORY_INFO[doc.category].name}{month && <span className="soft"> de {month}</span>}</h1>

      {doc.issues.length > 0 && (
        <div className={`notice ${doc.status === "excluded" ? "" : "notice-warn"}`}>
          {doc.issues.map((issue) => <p key={issue}>{issue}</p>)}
        </div>
      )}

      {doc.fileType && (
        <figure className="preview">
          {/* eslint-disable-next-line @next/next/no-img-element -- private file, must not go through the image optimizer */}
          {doc.fileType.startsWith("image/") && <img src={fileUrl} alt="La factura que subiste" />}
          <figcaption><a href={fileUrl} target="_blank" rel="noreferrer">Abrir {doc.fileName}</a></figcaption>
        </figure>
      )}

      <DocumentForm
        source={doc.source}
        values={{
          id: doc.id,
          category: doc.category,
          kind: doc.kind,
          issuerCuit: formatTaxId(doc.issuerCuit ?? ""),
          receiptType: doc.receiptType,
          pointOfSale: doc.pointOfSale,
          receiptNumber: doc.receiptNumber,
          issueDate: doc.issueDate ?? "",
          periodMonth: doc.periodMonth,
          amount: amountText(doc.amount),
        }}
      />
      {doc.loaded !== "no" && (
        <p className="notice">Ya la cargaste en SiRADIG. Si la cambiás o la borrás acá, hacé lo mismo allá.</p>
      )}
      <form action={removeDocument}>
        <input type="hidden" name="id" value={doc.id} />
        <SubmitButton className="link link-danger">Borrar esta factura</SubmitButton>
      </form>
    </div>
  );
}
