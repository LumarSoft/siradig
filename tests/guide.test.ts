import { describe, expect, test } from "vitest";
import { buildGuide, monthBlocks, plainAmount, type Block, type GuideDocument } from "@/lib/guide";
import { HEALTH_ISSUER, RENT_ISSUER } from "./helpers";

let next = 0;
const doc = (changes: Partial<GuideDocument> = {}): GuideDocument => {
  const month = changes.periodMonth ?? 1;
  return {
    id: `d${++next}`, category: "rent", kind: null, status: "ready", issuerCuit: RENT_ISSUER, receiptType: 11, pointOfSale: 3,
    receiptNumber: 1280 + month, issueDate: `2026-${String(month).padStart(2, "0")}-05`, periodMonth: month, amount: 900000, loaded: "no",
    ...changes,
  };
};
/** "Agregar...: Mes=Enero, Monto=1" is easier to read than the nested objects. */
const lines = (blocks: Block[]) => blocks.map((b) => `${b.title}: ${b.fields.map((f) => `${f.label}=${f.value}`).join(", ")}`);

test("amounts are written like SiRADIG shows them", () => {
  expect(plainAmount(900000)).toBe("900000");
  expect(plainAmount(912345.6)).toBe("912345.60");
});

test("only consecutive months with the same amount go together", () => {
  const months = [[1, 10], [2, 10], [3, 12], [5, 12], [6, 12]].map(([month, amount]) => ({ month, amount }));
  expect(lines(monthBlocks(months, "Monto Alquiler"))).toEqual([
    "Apretá «Agregar Rango de Meses»: Mes Desde=Enero, Mes Hasta=Febrero, Monto Mensual=10",
    "Apretá «Agregar Mes Individual»: Mes=Marzo, Monto Alquiler=12",
    "Apretá «Agregar Rango de Meses»: Mes Desde=Mayo, Mes Hasta=Junio, Monto Mensual=12",
  ]);
});

describe("rent", () => {
  test("one record per landlord, with the full rent and one receipt per month", () => {
    const guide = buildGuide("rent", [doc({ periodMonth: 2 }), doc({ periodMonth: 1 }), doc({ issuerCuit: "27300000008", periodMonth: 3 })]);
    expect(guide.issuers.map((i) => i.cuit)).toEqual([RENT_ISSUER, "27300000008"]);
    expect(guide.issuers[0].header[0]).toMatchObject({ label: "CUIT", value: RENT_ISSUER, kind: "copy" });
    expect(guide.issuers[0].steps.map((s) => s.title)).toEqual(["Enero", "Febrero"]);
    expect(lines(guide.issuers[0].steps[0].blocks)).toEqual([
      "En la fila de enero, apretá «Agregar Comprobante»: Fecha=05/01/2026, Tipo=Factura C, Número, primera parte=00003, Número, segunda parte=00001281, Monto=900000",
    ]);
  });
  test("never answers for the person about the contract or owning property", () => {
    const { header } = buildGuide("rent", [doc()]).issuers[0];
    expect(header.slice(1).every((f) => f.kind === "own")).toBe(true);
  });
  test("two invoices in a month add up, and each one keeps its receipt", () => {
    const [issuer] = buildGuide("rent", [doc(), doc({ receiptNumber: 50, amount: 100000 })]).issuers;
    expect(lines(issuer.months)).toEqual(["Apretá «Agregar Mes Individual»: Mes=Enero, Monto Alquiler=1000000"]);
    expect(issuer.steps).toHaveLength(1);
    expect(issuer.steps[0].blocks).toHaveLength(2);
  });
  test("counts what is loaded, and SiRADIG shows 40% of it", () => {
    const guide = buildGuide("rent", [doc({ loaded: "yes" }), doc({ periodMonth: 2, loaded: "yes" }), doc({ periodMonth: 3 })]);
    expect(guide).toMatchObject({ total: 3, done: 2 });
    expect(guide.issuers[0].expected).toBe(720000);
    expect(lines(guide.issuers[0].months)).toEqual(["Apretá «Agregar Mes Individual»: Mes=Marzo, Monto Alquiler=900000"]);
  });
  test("an invoice added to a loaded month sends it back to do", () => {
    const [issuer] = buildGuide("rent", [doc({ loaded: "yes" }), doc({ receiptNumber: 50, amount: 100000 })]).issuers;
    expect(issuer).toMatchObject({ done: 0, expected: 0, months: [] });
    expect(issuer.steps[0]).toMatchObject({ loaded: "changed", fix: expect.stringContaining("borralo") });
    expect(lines(issuer.steps[0].blocks)[0]).toBe("Apretá «Agregar Mes Individual»: Mes=Enero, Monto Alquiler=1000000");
  });
  test("leaves out what still needs a look", () => {
    expect(buildGuide("rent", [doc({ status: "review", amount: null }), doc({ status: "excluded" })]).total).toBe(0);
  });
  test("says where to look when a detail is missing", () => {
    const [block] = buildGuide("rent", [doc({ receiptType: null, pointOfSale: null, receiptNumber: null })]).issuers[0].steps[0].blocks;
    expect(block.fields.filter((f) => f.kind === "own").map((f) => f.label)).toEqual(["Tipo", "Número, primera parte", "Número, segunda parte"]);
  });
});

test("health plan: same steps, no questions about a contract", () => {
  const [issuer] = buildGuide("health", [doc({ category: "health", issuerCuit: HEALTH_ISSUER, amount: 150000 })]).issuers;
  expect(issuer.header).toHaveLength(1);
  expect(lines(issuer.months)).toEqual(["Apretá «Agregar Mes Individual»: Mes=Enero, Monto=150000"]);
});

test("education: one record per month and kind, and the person chooses the child", () => {
  const school = { category: "education", kind: "services", periodMonth: 3 } as const;
  const [issuer] = buildGuide("education", [doc(school), doc({ ...school, receiptNumber: 7 }), doc({ ...school, kind: "tools" })]).issuers;
  expect(issuer.steps.map((s) => s.title)).toEqual(["Marzo, cuota o arancel", "Marzo, útiles o uniforme"]);
  expect(lines(issuer.steps[1].blocks)[0]).toBe(`En «Entidad Proveedora»: CUIT=${RENT_ISSUER}, Tipo de Gasto=Herramientas educativas, Período=Marzo`);
  expect(issuer.steps[0].blocks.filter((b) => b.title.includes("Alta de Comprobante"))).toHaveLength(2);
  expect(issuer.steps[0].blocks[1].fields.every((f) => f.kind === "own")).toBe(true);
});

describe("domestic work", () => {
  const work = { category: "domestic", receiptType: null, pointOfSale: null, receiptNumber: null } as const;
  test("pairs the salary and the contributions of each month", () => {
    const [issuer] = buildGuide("domestic", [
      doc({ ...work, kind: "salary", amount: 400000 }),
      doc({ ...work, kind: "contribution", amount: 20000, issueDate: "2026-01-08" }),
      doc({ ...work, kind: "contribution", amount: 5000.5, issueDate: "2026-01-10" }),
    ]).issuers;
    expect(lines(issuer.steps[0].blocks)).toEqual([
      "Apretá «Agregar Detalle de Pagos»: Mes=Enero",
      "En «Contribución»: Monto=25000.50, Fecha de Pago=10/01/2026",
      "En «Retribución»: Monto=400000, Fecha de Pago=05/01/2026",
    ]);
    expect(issuer.steps[0].blocked).toBeUndefined();
  });
  test("a month with only one of them waits", () => {
    const guide = buildGuide("domestic", [doc({ ...work, kind: "salary", loaded: "yes" })]);
    expect(guide.issuers[0].steps[0].blocked).toContain("aportes");
    expect(guide.done).toBe(0);
  });
});
