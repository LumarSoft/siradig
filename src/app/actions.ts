"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isCategory, isKindOf } from "@/lib/categories";
import { DATA_CONSENT_VERSION } from "@/lib/consent";
import { parseAmount } from "@/lib/format";
import { defaultPeriodMonth } from "@/lib/review";
import { isValidTaxId, onlyDigits } from "@/lib/tax-id";
import { canLogIn, hasMailLeft, isInviteOpen, wasInvited } from "@/server/access";
import { createLoginToken, deleteAccount, normalizeEmail, redeemLoginToken } from "@/server/auth";
import { getDb } from "@/server/db";
import { createByHand, deleteDocument, markLoaded, MAX_DOCUMENTS, saveDocument } from "@/server/documents";
import { appUrl, isProduction } from "@/server/env";
import { sendLoginLink } from "@/server/mail";
import { profiles, users } from "@/server/schema";
import { clearSession, clientIp, requireConsent, requireUser, setSessionCookie } from "@/server/session";

// Every action is a public endpoint: each one checks the session by itself.

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
};

/* ── Login ── */

export type LoginState = { sent?: string; error?: string; devLink?: string };

export async function requestLogin(_: LoginState, form: FormData): Promise<LoginState> {
  const parsed = z.email().max(254).safeParse(normalizeEmail(text(form, "email")));
  if (!parsed.success) return { error: "Revisá el mail: parece incompleto." };
  const email = parsed.data;
  try {
    const db = getDb();
    const code = text(form, "invite");
    // Checked before looking at the email, so the answer says nothing about it.
    if (code && !(await isInviteOpen(db, code))) return { error: "Esta invitación ya no funciona. Pedile una nueva a quien te la pasó." };
    const listed = canLogIn(email);
    const invited = !listed && code !== "";
    const token = await createLoginToken(db, email, await clientIp(), invited);
    if (!token) return { error: "Pediste varios enlaces seguidos. Esperá 15 minutos y probá de nuevo." };
    // Same answer as a real send, so nobody can find out who is on the list.
    if (!listed && !invited && !(await wasInvited(db, email))) return { sent: email };
    if (!(await hasMailLeft(db))) {
      console.error("Daily email limit reached");
      return { error: "Hoy ya mandamos el máximo de mails. Probá de nuevo mañana." };
    }
    const link = `${appUrl()}/entrar/${token}`;
    await sendLoginLink(email, link);
    return isProduction ? { sent: email } : { sent: email, devLink: link };
  } catch (error) {
    console.error("Login link not sent", error);
    return { error: "No pudimos mandarte el mail. Probá de nuevo en un rato." };
  }
}

export async function confirmLogin(form: FormData) {
  const session = await redeemLoginToken(getDb(), text(form, "token"));
  if (!session) redirect("/entrar?vencido=1");
  await setSessionCookie(session);
  redirect("/facturas");
}

export async function logout() {
  await clearSession();
  redirect("/entrar");
}

/* ── Consent and answers ── */

export async function acceptDataUse(form: FormData) {
  const user = await requireUser();
  if (form.get("accept") !== "on") redirect("/bienvenida");
  const db = getDb();
  await db
    .update(users)
    .set({ dataConsentVersion: DATA_CONSENT_VERSION, dataConsentAt: new Date() })
    .where(eq(users.id, user.id));
  redirect("/facturas");
}

export type FormState = { error?: string };

export async function saveProfile(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireConsent();
  const monthlyGross = parseAmount(text(form, "monthlyGross"));
  if (!monthlyGross || monthlyGross > 1e10) return { error: "Poné tu sueldo bruto por mes, en pesos." };
  const children = z.coerce.number().int().min(0).max(20).safeParse(text(form, "children") || "0");
  if (!children.success) return { error: "Revisá la cantidad de hijos." };
  const cuil = onlyDigits(text(form, "cuil"));
  if (cuil && !isValidTaxId(cuil)) return { error: "Ese CUIL no es válido. Son 11 números. Si no lo tenés a mano, dejalo vacío." };

  const yes = (name: string) => form.get(name) === "si";
  const values = {
    monthlyGross: Math.round(monthlyGross),
    spouse: yes("spouse"),
    children: children.data,
    cuil: cuil || null,
    paysRent: yes("paysRent"),
    ownsProperty: yes("ownsProperty"),
    paysHealth: yes("paysHealth"),
    paysEducation: yes("paysEducation"),
    paysDomestic: yes("paysDomestic"),
    updatedAt: new Date(),
  };
  const db = getDb();
  await db
    .insert(profiles)
    .values({ userId: user.id, ...values })
    .onDuplicateKeyUpdate({ set: values });
  revalidatePath("/", "layout"); // the menu appears once there are answers
  redirect("/facturas");
}

/* ── Documents ── */

export async function addByHand(form: FormData) {
  const user = await requireConsent();
  const category = form.get("category");
  if (!isCategory(category)) return;
  const id = await createByHand(getDb(), user.id, category);
  redirect(id ? `/facturas/${id}` : "/facturas");
}

const optionalInt = (max: number) =>
  z
    .string()
    .transform((v) => (v === "" ? null : Number(v)))
    .pipe(z.number().int().min(1).max(max).nullable());

const documentForm = z.object({
  receiptType: optionalInt(999),
  pointOfSale: optionalInt(99999),
  receiptNumber: optionalInt(99999999),
  issueDate: z.union([z.iso.date(), z.literal("").transform(() => null)]),
  periodMonth: optionalInt(12),
});

export async function reviewDocument(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireConsent();
  const category = form.get("category");
  const fields = documentForm.safeParse({
    receiptType: text(form, "receiptType"),
    pointOfSale: onlyDigits(text(form, "pointOfSale")),
    receiptNumber: onlyDigits(text(form, "receiptNumber")),
    issueDate: text(form, "issueDate"),
    periodMonth: text(form, "periodMonth"),
  });
  if (!isCategory(category) || !fields.success) return { error: "Hay un dato que no se entiende. Revisá la fecha y los números." };

  const kind = text(form, "kind");
  const issuerCuit = onlyDigits(text(form, "issuerCuit"));
  if (issuerCuit && !isValidTaxId(issuerCuit)) return { error: "El CUIT o CUIL no es válido. Son 11 números: revisá si falta o sobra alguno." };
  const amountInput = text(form, "amount");
  const amount = amountInput ? parseAmount(amountInput) : null;
  if (amountInput && (!amount || amount > 1e11)) return { error: "Revisá el monto." };

  const saved = await saveDocument(getDb(), user.id, text(form, "id"), {
    category,
    kind: isKindOf(category, kind) ? kind : null,
    ...fields.data,
    periodMonth: fields.data.periodMonth ?? defaultPeriodMonth(fields.data.issueDate),
    issuerCuit: issuerCuit || null,
    amount,
  });
  if (!saved) return { error: "Esa factura ya no existe." };
  if (saved.status !== "ready") return { error: `Lo guardamos, pero todavía no cuenta. ${saved.issues.join(" ")}` };
  redirect("/facturas");
}

export async function removeDocument(form: FormData) {
  const user = await requireConsent();
  await deleteDocument(getDb(), user.id, text(form, "id"));
  revalidatePath("/facturas");
  redirect("/facturas");
}

/* ── Loading into SiRADIG ── */

const loadedInput = z.object({ ids: z.array(z.uuid()).min(1).max(MAX_DOCUMENTS), loaded: z.boolean() });

export async function setLoaded(ids: string[], loaded: boolean) {
  const user = await requireConsent();
  const input = loadedInput.safeParse({ ids, loaded });
  if (!input.success) return;
  await markLoaded(getDb(), user.id, input.data.ids, input.data.loaded);
  revalidatePath("/cargar", "layout");
}

/* ── Account ── */

export async function removeAccount(form: FormData) {
  const user = await requireUser();
  if (form.get("confirm") !== "on") redirect("/cuenta");
  await deleteAccount(getDb(), user);
  await clearSession();
  redirect("/entrar?borrado=1");
}
