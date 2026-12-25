export const CATEGORIES = ["rent", "health", "education", "domestic"] as const;
export type Category = (typeof CATEGORIES)[number];

type CategoryInfo = {
  name: string;
  /** Last part of the address of its loading guide. */
  slug: string;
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
    slug: "alquiler",
    ask: "Las facturas que te hizo el dueño por los meses de 2026.",
    hint: "Tiene que ser factura o documento equivalente. Un comprobante de transferencia no alcanza.",
    monthly: true,
    issuerLabel: "CUIT de quien te alquila",
  },
  health: {
    name: "Prepaga",
    slug: "prepaga",
    ask: "Las facturas de la prepaga de enero a diciembre.",
    hint: "Cuenta solo lo que pagaste de tu bolsillo. Si una parte la cubren los aportes de tu sueldo, corregí el monto.",
    monthly: true,
    issuerLabel: "CUIT de la prepaga",
  },
  education: {
    name: "Educación",
    slug: "educacion",
    ask: "Facturas del colegio, el jardín o la universidad de tus hijos, y de útiles y uniformes.",
    hint: "El hijo tiene que figurar en tus cargas de familia.",
    monthly: false,
    issuerLabel: "CUIT de quien emitió la factura",
  },
  domestic: {
    name: "Personal de casa",
    slug: "personal-de-casa",
    ask: "Los recibos de sueldo y los pagos de aportes de 2026. SiRADIG pide las dos cosas por cada mes.",
    hint: "Estos papeles no traen código QR, así que los datos los completás vos.",
    monthly: false,
    issuerLabel: "CUIL de quien trabaja en tu casa",
  },
};

export const isCategory = (value: unknown): value is Category => CATEGORIES.includes(value as Category);

/** SiRADIG splits education and domestic work in two, and an invoice does not say which one it is. */
export const KINDS = ["services", "tools", "salary", "contribution"] as const;
export type Kind = (typeof KINDS)[number];

export const KIND_INFO: Record<Kind, { category: Category; name: string; upload: string; amountHelp?: string }> = {
  services: { category: "education", name: "Cuota o arancel", upload: "Subir cuotas" },
  tools: { category: "education", name: "Útiles o uniforme", upload: "Subir útiles y uniformes" },
  salary: { category: "domestic", name: "Sueldo", upload: "Subir recibos de sueldo", amountHelp: "El sueldo bruto del recibo." },
  contribution: {
    category: "domestic",
    name: "Aportes y ART",
    upload: "Subir pagos de aportes",
    amountHelp: "Solo lo que figura con los códigos 946 (contribuciones) y 786 (ART). Lo demás no se puede restar.",
  },
};

export const kindsOf = (category: Category) => KINDS.filter((k) => KIND_INFO[k].category === category);
export const isKindOf = (category: Category, value: unknown): value is Kind => kindsOf(category).includes(value as Kind);

export const MONTHS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
] as const;
