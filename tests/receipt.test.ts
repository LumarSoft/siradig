import sharp from "sharp";
import { describe, expect, test } from "vitest";
import { parseReceiptQr } from "@/lib/receipt";
import { isValidTaxId } from "@/lib/tax-id";
import { detectFileType, readReceipt } from "@/server/read-file";
import { HEALTH_ISSUER, invoicePdf, OWN_CUIL, qrPng, qrText, RENT_ISSUER } from "./helpers";

test("tax id check digit", () => {
  for (const id of [RENT_ISSUER, HEALTH_ISSUER, OWN_CUIL]) expect(isValidTaxId(id)).toBe(true);
  for (const id of ["20123456780", "2012345678", "", "abcdefghijk"]) expect(isValidTaxId(id)).toBe(false);
});

describe("QR text", () => {
  test("reads an invoice", () => {
    expect(parseReceiptQr(qrText())).toEqual({
      issuerCuit: RENT_ISSUER, receiptType: 11, pointOfSale: 3, receiptNumber: 1284, issueDate: "2026-03-05",
      amount: 900000, currency: "PES", receiverDocType: 86, receiverDoc: OWN_CUIL,
    });
  });
  test("reads the example of ARCA's own specification", () => {
    const text =
      "https://www.afip.gob.ar/fe/qr/?p=eyJ2ZXIiOjEsImZlY2hhIjoiMjAyMC0xMC0xMyIsImN1aXQiOjMwMDAwMDAwMDA3LCJwdG9WdGEiOjEwLCJ0aXBvQ21wIjoxLCJucm9DbXAiOjk0LCJpbXBvcnRlIjoxMjEwMCwibW9uZWRhIjoiRE9MIiwiY3R6Ijo2NSwidGlwb0RvY1JlYyI6ODAsIm5yb0RvY1JlYyI6MjAwMDAwMDAwMDEsInRpcG9Db2RBdXQiOiJFIiwiY29kQXV0Ijo3MDQxNzA1NDM2NzQ3Nn0=";
    expect(parseReceiptQr(text)).toEqual({
      issuerCuit: "30000000007", receiptType: 1, pointOfSale: 10, receiptNumber: 94, issueDate: "2020-10-13",
      amount: 786500, currency: "DOL", receiverDocType: 80, receiverDoc: "20000000001",
    });
  });
  test("accepts the old domain and numbers written as text", () => {
    const text = qrText({ ptoVta: "00003", nroCmp: "00001284", importe: "900000.50" }).replace("arca.gob.ar", "afip.gob.ar");
    expect(parseReceiptQr(text)).toMatchObject({ pointOfSale: 3, receiptNumber: 1284, amount: 900000.5 });
  });
  test("converts foreign currency with the rate of the invoice", () => {
    expect(parseReceiptQr(qrText({ moneda: "DOL", importe: 100, ctz: 1650.5 }))).toMatchObject({ amount: 165050, currency: "DOL" });
  });
  test.each([
    ["plain text", "hola"],
    ["another site", qrText().replace("www.arca.gob.ar", "arca.gob.ar.example.com")],
    ["a payment QR", "https://www.mercadopago.com.ar/qr?p=abc"],
    ["broken data", "https://www.arca.gob.ar/fe/qr/?p=%%%"],
    ["an invalid CUIT", qrText({ cuit: 20123456780 })],
    ["an impossible date", qrText({ fecha: "2026-02-31" })],
  ])("ignores %s", (_, text) => expect(parseReceiptQr(text)).toBeNull());
});

describe("files", () => {
  test("PDF, with the code on the last page", async () => {
    const pdf = await invoicePdf(qrText(), 3);
    expect(detectFileType(pdf)).toBe("application/pdf");
    expect(await readReceipt(pdf, "application/pdf")).toMatchObject({ receiptNumber: 1284, amount: 900000 });
  });
  test("a tilted, noisy phone photo", async () => {
    const paper = await sharp({ create: { width: 1500, height: 2000, channels: 3, background: "#f2efe6" } })
      .composite([{ input: await qrPng(qrText(), 420), left: 130, top: 1400 }]).png().toBuffer();
    const photo = await sharp(paper).rotate(11, { background: "#7a6a58" }).blur(1.2).modulate({ brightness: 0.75 }).jpeg({ quality: 60 }).toBuffer();
    expect(detectFileType(photo)).toBe("image/jpeg");
    expect(await readReceipt(photo, "image/jpeg")).toMatchObject({ issuerCuit: RENT_ISSUER });
  });
  test("a file without a code, or damaged, is just not read", async () => {
    expect(await readReceipt(await qrPng("https://example.com"), "image/png")).toBeNull();
    expect(await readReceipt(Buffer.from("%PDF-1.7 broken"), "application/pdf")).toBeNull();
  });
  test("the type is decided by content", () => {
    expect(detectFileType(Buffer.from("<svg onload=alert(1)>"))).toBeNull();
    expect(detectFileType(Buffer.from("<!doctype html>"))).toBeNull();
  });
});
