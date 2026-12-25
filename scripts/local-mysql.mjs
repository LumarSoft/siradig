// A private MySQL for development and tests, separate from any other on this
// machine. It uses the installed `mysqld`, listens only on 127.0.0.1 and keeps
// its data in the given folder.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import mysql from "mysql2/promise";

const PLACES = ["/opt/homebrew/bin/mysqld", "/usr/local/bin/mysqld", "/usr/local/mysql/bin/mysqld", "/usr/sbin/mysqld"];

function findServer() {
  const found = PLACES.find(existsSync);
  if (!found) throw new Error("MySQL is not installed. Install it, or set DATABASE_URL to an existing database.");
  return found;
}

const freePort = () =>
  new Promise((resolve, reject) => {
    const probe = createServer().once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });

/** Starts the server and returns the address of an empty or existing `siradig` database. */
export async function startLocalMysql(dataDir) {
  const server = findServer();
  if (!existsSync(path.join(dataDir, "mysql.ibd"))) {
    mkdirSync(dataDir, { recursive: true });
    execFileSync(server, ["--no-defaults", "--initialize-insecure", `--datadir=${dataDir}`], { stdio: "ignore" });
  }
  const port = await freePort();
  // Socket paths have a limit of about 100 characters, so it goes in a short folder.
  const runDir = mkdtempSync(path.join(tmpdir(), "sdb-"));
  const child = spawn(
    server,
    ["--no-defaults", `--datadir=${dataDir}`, `--port=${port}`, "--bind-address=127.0.0.1", "--mysqlx=OFF",
      `--socket=${runDir}/s`, `--pid-file=${runDir}/p`, "--skip-log-bin", "--sql-mode=NO_ENGINE_SUBSTITUTION", "--innodb-flush-log-at-trx-commit=2"],
    { stdio: "ignore" },
  );
  const stop = () => new Promise((done) => (child.exitCode === null ? child.once("exit", done) && child.kill() : done()));
  process.once("exit", () => child.kill());

  const root = `mysql://root@127.0.0.1:${port}`;
  for (let attempt = 0; ; attempt++) {
    try {
      const connection = await mysql.createConnection(root);
      await connection.query("create database if not exists siradig character set utf8mb4");
      await connection.end();
      return { url: `${root}/siradig`, stop };
    } catch (error) {
      if (child.exitCode !== null || attempt > 100) throw new Error("The local MySQL did not start", { cause: error });
      await new Promise((wait) => setTimeout(wait, 150));
    }
  }
}
