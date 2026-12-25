import { estimate, type Amounts, type Estimate } from "./calc";
import { CATEGORIES, CATEGORY_INFO, type Category } from "./categories";
import type { Status } from "./review";

type Item = { category: Category; status: Status; amount: number | null; periodMonth: number | null };
type Answers = {
  monthlyGross: number;
  spouse: boolean;
  children: number;
  ownsProperty: boolean;
  paysRent: boolean;
  paysHealth: boolean;
  paysEducation: boolean;
  paysDomestic: boolean;
};

export type Summary = {
  paid: Amounts;
  estimate: Estimate;
  /** Documents that still need the person. */
  pending: number;
  /** Months of 2026 without an invoice, for expenses that come every month. */
  gaps: { category: Category; months: number[]; extraSaving: number }[];
};

/** Expenses that apply to this person. Rent does not, for property owners. */
export function activeCategories(a: Answers): Category[] {
  const applies: Record<Category, boolean> = {
    rent: a.paysRent && !a.ownsProperty,
    health: a.paysHealth,
    education: a.paysEducation,
    domestic: a.paysDomestic,
  };
  return CATEGORIES.filter((c) => applies[c]);
}

export function summarize(answers: Answers, items: Item[]): Summary {
  const active = activeCategories(answers);
  const ready = items.filter((i) => i.status === "ready" && active.includes(i.category));
  const paid: Amounts = { rent: 0, health: 0, education: 0, domestic: 0 };
  for (const item of ready) paid[item.category] += item.amount ?? 0;

  const run = (amounts: Amounts) => estimate({ ...answers, paid: amounts });
  const result = run(paid);

  const gaps = active
    .filter((c) => CATEGORY_INFO[c].monthly && paid[c] > 0)
    .map((category) => {
      const covered = new Set(ready.filter((i) => i.category === category).map((i) => i.periodMonth));
      const months = Array.from({ length: 12 }, (_, i) => i + 1).filter((m) => !covered.has(m));
      // Assumes the missing months cost the same as the average of the others.
      const average = paid[category] / covered.size;
      const complete = run({ ...paid, [category]: paid[category] + average * months.length });
      return { category, months, extraSaving: complete.saving - result.saving };
    })
    .filter((gap) => gap.months.length > 0);

  return { paid, estimate: result, pending: items.filter((i) => i.status === "review" && active.includes(i.category)).length, gaps };
}
