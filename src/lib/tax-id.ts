const WEIGHTS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

export const onlyDigits = (value: string) => value.replace(/\D/g, "");

/** Checks length and the check digit of a CUIT or CUIL. */
export function isValidTaxId(value: string) {
  if (!/^\d{11}$/.test(value)) return false;
  const sum = WEIGHTS.reduce((total, weight, i) => total + weight * Number(value[i]), 0);
  const check = (11 - (sum % 11)) % 11;
  return check === Number(value[10]);
}

export const formatTaxId = (value: string) => value.replace(/^(\d{2})(\d{8})(\d)$/, "$1-$2-$3");
