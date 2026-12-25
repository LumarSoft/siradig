import "server-only";
import { drizzle, type MySql2Database } from "drizzle-orm/mysql2";
import { createPool } from "mysql2/promise";
import { connectionOptions } from "./connection.mjs";
import * as schema from "./schema";

export type Db = MySql2Database<typeof schema>;

export function connect(url = process.env.DATABASE_URL): Db {
  // Few connections: every serverless instance keeps its own pool.
  const pool = createPool({ ...connectionOptions(url), connectionLimit: 3, maxIdle: 1, idleTimeout: 30_000 });
  return drizzle(pool, { schema, mode: "default" });
}

// Survives hot reloads in development.
const store = globalThis as unknown as { __db?: Db };

export function getDb(): Db {
  return (store.__db ??= connect());
}
