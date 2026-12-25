import { expect, test } from "vitest";
import { estimate, type EstimateInput } from "@/lib/calc";

const person = (input: Partial<Omit<EstimateInput, "paid">> & { paid?: Partial<EstimateInput["paid"]> }) =>
  estimate({
    monthlyGross: 4_200_000, spouse: false, children: 0, ownsProperty: false, ...input,
    paid: { rent: 0, health: 0, education: 0, domestic: 0, ...input.paid },
  });

// The three worked cases of the phase 1 report, to the peso.
test("case A: rent and health plan", () => {
  expect(person({ paid: { rent: 10_800_000, health: 1_800_000 } }).saving).toBeCloseTo(627616.7, -1);
});
test("case B: two children, school, domestic staff and health plan", () => {
  const r = person({ monthlyGross: 6_500_000, children: 2, paid: { education: 5e6, domestic: 4.2e6, health: 4.8e6 } });
  expect(r.allowed.health).toBeCloseTo(3409309.36, -1);
  expect(r.saving).toBeCloseTo(2292993.41, -1);
});
test("case C: high salary with capped rent and domestic staff", () => {
  const r = person({ monthlyGross: 12_000_000, paid: { rent: 21.6e6, domestic: 7.5e6, health: 4.2e6 } });
  expect(r.saving).toBeCloseTo(5683769.95, -1);
});
test("no tax below the published salary floor", () => {
  expect(person({ monthlyGross: 3_400_000 }).taxBefore).toBe(0);
  expect(person({ monthlyGross: 3_600_000 }).taxBefore).toBeGreaterThan(0);
});
test("rent does not count for property owners", () => {
  expect(person({ ownsProperty: true, paid: { rent: 10_800_000 } }).saving).toBe(0);
});
