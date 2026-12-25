import "server-only";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

export const isProduction = process.env.NODE_ENV === "production";

/** Local data (embedded database and development key). Ignored by git. */
export const LOCAL_DATA_DIR = path.join(process.cwd(), ".data");

export function appUrl(): string {
  const url = process.env.APP_URL;
  if (url) return url.replace(/\/$/, "");
  if (isProduction) throw new Error("APP_URL is required in production");
  return "http://localhost:3000";
}

/** 32-byte key for the uploaded files. In development one is generated once. */
export function fileKey(): Buffer {
  const configured = process.env.FILE_ENCRYPTION_KEY;
  if (configured) {
    const key = Buffer.from(configured, "base64");
    if (key.length !== 32) throw new Error("FILE_ENCRYPTION_KEY must be 32 bytes in base64");
    return key;
  }
  if (isProduction) throw new Error("FILE_ENCRYPTION_KEY is required in production");
  const file = path.join(LOCAL_DATA_DIR, "dev-file-key");
  if (!existsSync(file)) {
    mkdirSync(LOCAL_DATA_DIR, { recursive: true });
    writeFileSync(file, randomBytes(32).toString("base64"), { mode: 0o600 });
  }
  return Buffer.from(readFileSync(file, "utf8"), "base64");
}
