import { describe, expect, test } from "vitest";
import { assess, type Reviewable } from "@/lib/review";
import { summarize } from "@/lib/summary";
import { HEALTH_ISSUER, OWN_CUIL, RENT_ISSUER } from "./helpers";

const base: Reviewable = {
  category: "rent", kind: null, issuerCuit: RENT_ISSUER, receiptType: 11, issueDate: "2026-03-05", periodMonth: 3, amount: 900000,
  currency: "PES", receiverDocType: 86, receiverDoc: OWN_CUIL, confirmed: false,
};
const check = (changes: Partial<Reviewable>, context = {}) =>
  assess({ ...base, ...changes }, { cuil: OWN_CUIL, isDuplicate: false, ...context });

describe("status of a document", () => {
  test("a clean invoice is ready", () => expect(check({})).toEqual({ status: "ready", issues: [], canConfirm: true }));
  test.each([
    ["duplicates", {}, { isDuplicate: true }],
    ["credit notes", { receiptType: 13 }, {}],
    ["another year", { issueDate: "2025-06-10", periodMonth: 6 }, {}],
  ])("%s never count, even if confirmed", (_, changes, context) => {
    expect(check({ ...changes, confirmed: true }, context)).toMatchObject({ status: "excluded", canConfirm: false });
  });
  test.each([
    ["someone else's name", { receiverDoc: "20123456786" }],
    ["no name", { receiverDocType: 99, receiverDoc: null }],
    ["foreign currency", { currency: "DOL" }],
    ["a health plan with a personal CUIT", { category: "health" as const }],
    ["an invoice issued in January 2027 for December", { issueDate: "2027-01-05", periodMonth: 12 }],
  ])("%s needs a look and then counts", (_, changes) => {
    expect(check(changes).status).toBe("review");
    expect(check(changes).issues).toHaveLength(1);
    expect(check({ ...changes, confirmed: true }).status).toBe("ready");
  });
  test("missing data cannot be confirmed away", () => {
    const result = check({ issuerCuit: null, amount: null, confirmed: true });
    expect(result).toEqual({ status: "review", issues: ["Falta el CUIT y el monto."], canConfirm: false });
  });
  test.each([
    ["education", "salary", "Falta si es cuota o útiles."],
    ["domestic", null, "Falta si es sueldo o aportes."],
  ] as const)("%s needs its own kind of expense", (category, kind, issue) => {
    expect(check({ category, kind, confirmed: true })).toEqual({ status: "review", issues: [issue], canConfirm: false });
    expect(check({ category, kind: category === "education" ? "tools" : "salary" }).status).toBe("ready");
  });
  test("a DNI matches the CUIL that contains it", () => {
    expect(check({ receiverDocType: 96, receiverDoc: "30000000" }).status).toBe("ready");
  });
  test("a company health plan is fine", () => {
    expect(check({ category: "health", issuerCuit: HEALTH_ISSUER }).status).toBe("ready");
  });
});

describe("summary", () => {
  const answers = {
    monthlyGross: 4_200_000, spouse: false, children: 0, ownsProperty: false,
    paysRent: true, paysHealth: true, paysEducation: false, paysDomestic: false,
  };
  const rent = (months: number, status: "ready" | "review" = "ready") =>
    Array.from({ length: months }, (_, i) => ({ category: "rent" as const, status, amount: 900_000, periodMonth: i + 1 }));

  test("only counts ready documents", () => {
    const s = summarize(answers, [...rent(2), ...rent(3, "review")]);
    expect(s.paid.rent).toBe(1_800_000);
    expect(s.pending).toBe(3);
  });
  test("points out missing months and what they would add", () => {
    const partial = summarize(answers, rent(9));
    expect(partial.gaps).toHaveLength(1);
    expect(partial.gaps[0].months).toEqual([10, 11, 12]);
    const full = summarize(answers, rent(12));
    expect(partial.estimate.saving + partial.gaps[0].extraSaving).toBeCloseTo(full.estimate.saving, 2);
    expect(full.gaps).toHaveLength(0);
  });
  test("ignores expenses that no longer apply", () => {
    expect(summarize({ ...answers, ownsProperty: true }, rent(12)).estimate.saving).toBe(0);
  });
});
