// Applies pending migrations to DATABASE_URL.
import path from "node:path";
import { pathToFileURL } from "node:url";
import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import mysql from "mysql2/promise";
import { connectionOptions } from "../src/server/connection.mjs";

export async function applyMigrations(url) {
  const connection = await mysql.createConnection(connectionOptions(url));
  try {
    await migrate(drizzle(connection), { migrationsFolder: path.join(import.meta.dirname, "../drizzle") });
  } finally {
    await connection.end();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await applyMigrations(process.env.DATABASE_URL);
  console.log("Migrations applied");
}
