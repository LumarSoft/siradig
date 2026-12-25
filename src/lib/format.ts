const integer = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const cents = new Intl.NumberFormat("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const money = (value: number) => `$${integer.format(Math.round(value))}`;

/** For inputs: shows cents only when there are any. */
export const amountText = (value: number | null) =>
  value === null ? "" : Number.isInteger(value) ? integer.format(value) : cents.format(value);

/** For comparing with SiRADIG, where rounding would look like a mistake. */
export const exactMoney = (value: number) => `$${amountText(Math.round(value * 100) / 100)}`;

/** Reads "900.000", "900.000,50" and "900000.5". Returns null when it is not a number. */
export function parseAmount(text: string): number | null {
  const clean = text.replace(/[$\s]/g, "");
  const normal = clean.includes(",") || !/^\d+\.\d{1,2}$/.test(clean) ? clean.replace(/\./g, "").replace(",", ".") : clean;
  return /^\d+(\.\d+)?$/.test(normal) ? Math.round(Number(normal) * 100) / 100 : null;
}

export const dateText = (iso: string) => iso.split("-").reverse().join("/");

/** a•••@gmail.com */
export const maskEmail = (email: string) => email.replace(/^(.).*(?=@)/, "$1•••");
