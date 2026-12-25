// Starts the app for development. Without DATABASE_URL it brings its own MySQL.
import { spawn } from "node:child_process";
import path from "node:path";
import { startLocalMysql } from "./local-mysql.mjs";
import { applyMigrations } from "./migrate.mjs";

const root = path.join(import.meta.dirname, "..");
const local = process.env.DATABASE_URL ? null : await startLocalMysql(path.join(root, ".data/mysql"));
const url = local?.url ?? process.env.DATABASE_URL;
if (local) await applyMigrations(url);

const next = spawn(process.execPath, [path.join(root, "node_modules/next/dist/bin/next"), "dev", ...process.argv.slice(2)], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, DATABASE_URL: url },
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => next.kill(signal));
next.once("exit", async (code) => {
  await local?.stop();
  process.exit(code ?? 0);
});
