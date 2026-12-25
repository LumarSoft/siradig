import { PDFDocument } from "pdf-lib";
import QRCode from "qrcode";

export const RENT_ISSUER = "20123456786";
export const HEALTH_ISSUER = "30500000003";
export const OWN_CUIL = "27300000008";

/** Text of an invoice QR, following ARCA's specification. */
export function qrText(overrides: Record<string, unknown> = {}) {
  const data = {
    ver: 1, fecha: "2026-03-05", cuit: Number(RENT_ISSUER), ptoVta: 3, tipoCmp: 11, nroCmp: 1284, importe: 900000,
    moneda: "PES", ctz: 1, tipoDocRec: 86, nroDocRec: Number(OWN_CUIL), tipoCodAut: "E", codAut: 70417054367476,
    ...overrides,
  };
  return `https://www.arca.gob.ar/fe/qr/?p=${Buffer.from(JSON.stringify(data)).toString("base64")}`;
}

export const qrPng = (text: string, width = 240) => QRCode.toBuffer(text, { width, margin: 4 });

/** An A4 invoice with a QR about 3 cm wide, like a printed one. */
export async function invoicePdf(text: string, pages = 1) {
  const pdf = await PDFDocument.create();
  const image = await pdf.embedPng(await qrPng(text, 400));
  for (let i = 0; i < pages; i++) {
    const page = pdf.addPage([595, 842]);
    page.drawText(`Factura C - hoja ${i + 1}`, { x: 40, y: 780 });
    if (i === pages - 1) page.drawImage(image, { x: 40, y: 40, width: 85, height: 85 });
  }
  return Buffer.from(await pdf.save());
}
