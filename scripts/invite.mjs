// Invite link: lets people in without adding each email to ALLOWED_EMAILS.
//
//   node scripts/invite.mjs new | off | status
//
// There is one open link at a time. Closing it stops new people; those who
// already came in keep their account, and with it the way to delete their data.
import { createHash, randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";
import mysql from "mysql2/promise";
import { connectionOptions } from "../src/server/connection.mjs";

export async function runInvite(databaseUrl, command, appUrl = "http://localhost:3000") {
  if (!["new", "off", "status"].includes(command)) throw new Error("Usage: node scripts/invite.mjs new | off | status");
  const connection = await mysql.createConnection(connectionOptions(databaseUrl));
  try {
    if (command !== "status")
      await connection.query("UPDATE invites SET closed_at = UTC_TIMESTAMP(3) WHERE closed_at IS NULL");
    if (command === "new") {
      const code = randomBytes(16).toString("base64url");
      const hash = createHash("sha256").update(code).digest("hex");
      await connection.execute("INSERT INTO invites (code_hash, created_at) VALUES (?, UTC_TIMESTAMP(3))", [hash]);
      // Only the hash is stored, so this is the one time the link can be shown.
      return `${appUrl.replace(/\/$/, "")}/invitacion/${code}`;
    }
    const [[{ open }]] = await connection.query("SELECT COUNT(*) AS open FROM invites WHERE closed_at IS NULL");
    const [[{ people }]] = await connection.query("SELECT COUNT(*) AS people FROM users WHERE invited_at IS NOT NULL");
    return `Invitación ${open ? "prendida" : "apagada"}. Cuentas creadas con invitación: ${people}.`;
  } finally {
    await connection.end();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href)
  console.log(await runInvite(process.env.DATABASE_URL, process.argv[2], process.env.APP_URL));
