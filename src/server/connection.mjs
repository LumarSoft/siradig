// Plain JavaScript because both the app and the command-line scripts use it.

const LOCAL = new Set(["localhost", "127.0.0.1", "::1"]);

/**
 * Options for mysql2. Connections that leave the machine are always encrypted
 * and verified: the database holds personal data. For a server with its own
 * certificate authority, put that certificate in DATABASE_CA.
 *
 * @param {string | undefined} uri
 * @returns {import("mysql2").PoolOptions}
 */
export function connectionOptions(uri) {
  if (!uri) throw new Error("DATABASE_URL is required");
  const local = LOCAL.has(new URL(uri).hostname);
  return {
    uri,
    timezone: "Z",
    charset: "utf8mb4",
    ...(local ? {} : { ssl: { minVersion: "TLSv1.2", rejectUnauthorized: true, ca: process.env.DATABASE_CA || undefined } }),
  };
}
