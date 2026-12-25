/**
 * How much less income tax an employee would pay in the 2026 annual settlement.
 * Same method and figures as the landing calculator (LumarSoft/siradig-landing).
 *
 * NOT YET VALIDATED BY AN ACCOUNTANT. Open points are listed in README.md.
 *
 * Sources, checked on 2026-12-24:
 *  - Art. 30: https://www.arca.gob.ar/gananciasYBienes/ganancias/personas-humanas-sucesiones-indivisas/deducciones/documentos/Deducciones-personales-art-30-liq-anual-2026.pdf
 *  - Art. 94: https://www.afip.gob.ar/gananciasYBienes/ganancias/personas-humanas-sucesiones-indivisas/declaracion-jurada/documentos/Tabla-Art-94-LIG-liquidacion-anual-y-final-2026.pdf
 *  - Caps: https://www.arca.gob.ar/gananciasYBienes/ganancias/personas-humanas-sucesiones-indivisas/deducciones/deducciones-generales.asp
 */
export const TABLES = {
  period: 2026,
  checkedOn: "2026-12-24",
  personal: { nonTaxable: 6019671.36, employeeSpecial: 28894422.56, spouse: 5669323.06, child: 2859060.31, factor: 13 / 12 },
  // [lower bound, fixed amount, rate over the excess]
  scale: [
    [0, 0, 0.05],
    [2336953.69, 116847.68, 0.09],
    [4673907.36, 327173.52, 0.12],
    [7010861.05, 607607.96, 0.15],
    [10516291.59, 1133422.54, 0.19],
    [21032583.18, 3131517.94, 0.23],
    [31548874.77, 5550265.01, 0.27],
    [47323312.16, 9809363.1, 0.31],
    [70984968.25, 17144476.49, 0.35],
  ],
  // Only the December caps are known; the months in between are interpolated.
  payroll: { rate: 0.17, capDecember2025: 3731212.01, capDecember2026: 4967183.95 },
  caps: { rentRate: 0.4, rent: 6019671.36, domestic: 6019671.36, education: 2407868.54, healthRate: 0.05 },
} as const;

export type Amounts = { rent: number; health: number; education: number; domestic: number };

export type EstimateInput = {
  monthlyGross: number;
  spouse: boolean;
  children: number;
  ownsProperty: boolean;
  /** Yearly amounts paid. */
  paid: Amounts;
};

export type Estimate = {
  gross: number;
  contributions: number;
  personal: number;
  taxBefore: number;
  taxAfter: number;
  allowed: Amounts;
  allowedTotal: number;
  saving: number;
};

function contributionBase(monthlyGross: number) {
  const { capDecember2025, capDecember2026 } = TABLES.payroll;
  const growth = (capDecember2026 / capDecember2025) ** (1 / 12);
  let total = 0;
  for (let month = 1; month <= 12; month++) {
    const cap = capDecember2025 * growth ** month;
    total += Math.min(monthlyGross, cap);
    // Half a 13th salary is paid in June and in December, each capped at half.
    if (month === 6 || month === 12) total += Math.min(monthlyGross / 2, cap / 2);
  }
  return total;
}

export function taxOn(taxable: number) {
  if (taxable <= 0) return 0;
  const [from, fixed, rate] = TABLES.scale.findLast(([lower]) => taxable > lower)!;
  return fixed + (taxable - from) * rate;
}

export function estimate({ monthlyGross, spouse, children, ownsProperty, paid }: EstimateInput): Estimate {
  const { personal: p, caps } = TABLES;
  const gross = monthlyGross * 13;
  const contributions = contributionBase(monthlyGross) * TABLES.payroll.rate;
  const net = gross - contributions;
  const personal = (p.nonTaxable + p.employeeSpecial + (spouse ? p.spouse : 0) + children * p.child) * p.factor;

  const rent = ownsProperty ? 0 : Math.min(paid.rent * caps.rentRate, caps.rent);
  const education = Math.min(paid.education, caps.education);
  const domestic = Math.min(paid.domestic, caps.domestic);
  const health = Math.min(paid.health, caps.healthRate * Math.max(0, net - rent - education - domestic));

  const allowedTotal = rent + health + education + domestic;
  const taxBefore = taxOn(net - personal);
  const taxAfter = taxOn(net - personal - allowedTotal);
  return {
    gross,
    contributions,
    personal,
    taxBefore,
    taxAfter,
    allowed: { rent, health, education, domestic },
    allowedTotal,
    saving: taxBefore - taxAfter,
  };
}
