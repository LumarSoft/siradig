import { getDb } from "@/server/db";
import { getFile } from "@/server/documents";
import { fileKey } from "@/server/env";
import { getUser } from "@/server/session";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) return new Response(null, { status: 401 });
  const file = await getFile(await getDb(), user.id, (await params).id, fileKey());
  if (!file) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(file.bytes), {
    headers: {
      "Content-Type": file.type,
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
    },
  });
}
