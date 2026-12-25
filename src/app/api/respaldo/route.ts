import { createBackup } from "@/server/backup";
import { getDb } from "@/server/db";
import { fileKey } from "@/server/env";
import { allow } from "@/server/rate-limit";
import { getUser, hasConsent } from "@/server/session";

export async function GET() {
  const user = await getUser();
  if (!user || !hasConsent(user)) return new Response(null, { status: 401 });
  const db = getDb();
  if (!(await allow(db, "backup", user.id, 20, 60 * 60_000))) return new Response("Bajaste el respaldo muchas veces seguidas. Esperá un rato.", { status: 429 });
  return new Response(await createBackup(db, user.id, fileKey()), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="respaldo-siradig-2026.zip"',
      "Cache-Control": "private, no-store",
    },
  });
}
