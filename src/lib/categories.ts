export const CATEGORIES = ["rent", "health", "education", "domestic"] as const;
export type Category = (typeof CATEGORIES)[number];

type CategoryInfo = {
  name: string;
  /** What to gather. */
  ask: string;
  hint: string;
  /** Rent and health plan come once a month, so gaps can be pointed out. */
  monthly: boolean;
  issuerLabel: string;
};

export const CATEGORY_INFO: Record<Category, CategoryInfo> = {
  rent: {
    name: "Alquiler",
    ask: "Las facturas que te hizo el dueño por los meses de 2026.",
    hint: "Tiene que ser factura o documento equivalente. Un comprobante de transferencia no alcanza.",
    monthly: true,
    issuerLabel: "CUIT de quien te alquila",
  },
  health: {
    name: "Prepaga",
    ask: "Las facturas de la prepaga de enero a diciembre.",
    hint: "Cuenta solo lo que pagaste de tu bolsillo. Si una parte la cubren los aportes de tu sueldo, corregí el monto.",
    monthly: true,
    issuerLabel: "CUIT de la prepaga",
  },
  education: {
    name: "Educación",
    ask: "Facturas del colegio, el jardín o la universidad de tus hijos, y de útiles y uniformes.",
    hint: "El hijo tiene que figurar en tus cargas de familia.",
    monthly: false,
    issuerLabel: "CUIT de quien emitió la factura",
  },
  domestic: {
    name: "Personal de casa",
    ask: "Los recibos de sueldo y los pagos de aportes de 2026.",
    hint: "Estos papeles no traen código QR, así que los datos los completás vos.",
    monthly: false,
    issuerLabel: "CUIL de quien trabaja en tu casa",
  },
};

export const isCategory = (value: unknown): value is Category => CATEGORIES.includes(value as Category);

export const MONTHS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
] as const;
