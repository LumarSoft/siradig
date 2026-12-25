import { isCategory, isKindOf } from "@/lib/categories";
import { getDb } from "@/server/db";
import { createFromFile, MAX_FILE_BYTES, type UploadError } from "@/server/documents";
import { fileKey } from "@/server/env";
import { allow } from "@/server/rate-limit";
import { getUser, hasConsent } from "@/server/session";

const MESSAGES: Record<UploadError, string> = {
  "too-big": "pesa más de 4 MB. Probá con una foto más chica o con el PDF.",
  "bad-type": "no es un archivo que podamos abrir. Aceptamos PDF y fotos en JPG, PNG o WebP.",
  "too-many": "llegaste al máximo de 200 facturas.",
};

const fail = (status: number, error: string) => Response.json({ error }, { status });

export async function POST(request: Request) {
  // The session cookie is SameSite=Lax; this also stops same-site subdomains.
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== host) return fail(403, "Pedido no permitido.");

  const user = await getUser();
  if (!user || !hasConsent(user)) return fail(401, "Tu sesión venció. Volvé a entrar.");

  const db = getDb();
  if (!(await allow(db, "upload", user.id, 300, 60 * 60_000))) return fail(429, "Subiste muchos archivos seguidos. Esperá un rato.");
  // Leaves room for the multipart envelope around the file.
  if (Number(request.headers.get("content-length") ?? 0) > MAX_FILE_BYTES + 10_000) return fail(413, MESSAGES["too-big"]);

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const category = form?.get("category");
  const kind = form?.get("kind");
  if (!(file instanceof File) || !isCategory(category)) return fail(400, "No llegó ningún archivo.");

  const bytes = Buffer.from(await file.arrayBuffer());
  const result = await createFromFile(db, user.id, { bytes, name: file.name, category, kind: isKindOf(category, kind) ? kind : null }, fileKey());
  if ("error" in result) return fail(422, MESSAGES[result.error]);
  return Response.json(result, { status: 201 });
}
