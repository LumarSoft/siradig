import { randomBytes } from "node:crypto";
import { strFromU8, unzipSync } from "fflate";
import { eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, inject, test, vi } from "vitest";
import { DELETE, OPTIONS, POST } from "@/app/api/lista-de-espera/route";
import { hasAccess, hasMailLeft, isInviteOpen, wasInvited } from "@/server/access";
import * as auth from "@/server/auth";
import { createBackup } from "@/server/backup";
import { sha256 } from "@/server/crypto";
import { connect, type Db } from "@/server/db";
import * as docs from "@/server/documents";
import * as t from "@/server/schema";
import { runInvite } from "../scripts/invite.mjs";
import { invoicePdf, qrText } from "./helpers";

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "1.1.1.1" }), cookies: async () => null }));

let db: Db;
const key = randomBytes(32);
beforeAll(() => { db = connect(inject("databaseUrl")); });
beforeEach(async () => { for (const table of [t.users, t.loginTokens, t.rateLimits, t.invites, t.waitlist]) await db.delete(table); });

async function signIn(email: string) {
  const token = await auth.createLoginToken(db, email, "1.1.1.1");
  const session = await auth.redeemLoginToken(db, token!);
  return { session: session!, user: (await auth.findSessionUser(db, session!))! };
}

describe("login", () => {
  test("a link works once and opens a session", async () => {
    const token = (await auth.createLoginToken(db, "ana@example.com", "1.1.1.1"))!;
    expect(await auth.peekLoginToken(db, token)).toBe("ana@example.com");
    const results = await Promise.all([auth.redeemLoginToken(db, token), auth.redeemLoginToken(db, token)]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await auth.peekLoginToken(db, token)).toBeNull();
    expect((await auth.findSessionUser(db, results.find(Boolean)!))?.email).toBe("ana@example.com");
  });
  test("an expired or made-up link does nothing", async () => {
    const token = (await auth.createLoginToken(db, "ana@example.com", "1.1.1.1"))!;
    await db.update(t.loginTokens).set({ expiresAt: new Date(Date.now() - 1000) });
    expect(await auth.redeemLoginToken(db, token)).toBeNull();
    expect(await auth.redeemLoginToken(db, "invented")).toBeNull();
    expect(await db.select().from(t.users)).toHaveLength(0);
  });
  test("logging in twice keeps one account", async () => {
    const first = await signIn("ana@example.com");
    const second = await signIn("ana@example.com");
    expect(second.user.id).toBe(first.user.id);
  });
  test("tokens are never stored as they are", async () => {
    const token = (await auth.createLoginToken(db, "ana@example.com", "1.1.1.1"))!;
    const [row] = await db.select().from(t.loginTokens);
    expect(row.tokenHash).toBe(sha256(token));
    expect(JSON.stringify(row)).not.toContain(token);
  });
  test("a lookalike address never opens somebody else's account", async () => {
    const ana = await signIn("ana@example.com");
    // MySQL's usual collations would consider these equal to the one above.
    for (const email of ["ANA@example.com", "ana@EXAMPLE.com"]) {
      const other = await signIn(email);
      expect(other.user.id).not.toBe(ana.user.id);
    }
    await expect(auth.createLoginToken(db, "aná@example.com", "1.1.1.1")).rejects.toThrow();
  });
  test("stops after five links for the same address", async () => {
    for (let i = 0; i < 5; i++) expect(await auth.createLoginToken(db, "ana@example.com", `1.1.1.${i}`)).not.toBeNull();
    expect(await auth.createLoginToken(db, "ana@example.com", "9.9.9.9")).toBeNull();
    expect(await auth.createLoginToken(db, "otra@example.com", "9.9.9.9")).not.toBeNull();
  });
  test("the whole app stops sending at the daily limit", async () => {
    for (let i = 0; i < 3; i++) expect(await hasMailLeft(db, 3)).toBe(true);
    expect(await hasMailLeft(db, 3)).toBe(false);
  });
  test("logout and expiry close the session", async () => {
    const { session } = await signIn("ana@example.com");
    await auth.endSession(db, session);
    expect(await auth.findSessionUser(db, session)).toBeNull();
    const again = await signIn("ana@example.com");
    await db.update(t.sessions).set({ expiresAt: new Date(Date.now() - 1000) });
    expect(await auth.findSessionUser(db, again.session)).toBeNull();
  });
});

describe("invites", () => {
  const url = inject("databaseUrl");
  const newCode = async () => (await runInvite(url, "new", "https://app.example.com/")).match(/^https:\/\/app\.example\.com\/invitacion\/([\w-]{22})$/)![1];

  test("an open link works, until it is closed or replaced", async () => {
    const first = await newCode();
    expect(await isInviteOpen(db, first)).toBe(true);
    for (const code of ["", "invented", first.toUpperCase()]) expect(await isInviteOpen(db, code)).toBe(false);
    const second = await newCode();
    expect(await isInviteOpen(db, first)).toBe(false);
    expect(await isInviteOpen(db, second)).toBe(true);
    expect(await runInvite(url, "off")).toBe("Invitación apagada. Cuentas creadas con invitación: 0.");
    expect(await isInviteOpen(db, second)).toBe(false);
    expect(JSON.stringify(await db.select().from(t.invites))).not.toContain(second);
    await expect(runInvite(url, "borrar")).rejects.toThrow(/Usage/);
  });
  test("whoever came in with one keeps the access after it is closed", async () => {
    vi.stubEnv("ALLOWED_EMAILS", "ana@example.com");
    await newCode();
    const token = await auth.createLoginToken(db, "beto@example.com", "1.1.1.1", true);
    expect(await wasInvited(db, "beto@example.com")).toBe(false); // asking for the link is not enough
    const user = (await auth.findSessionUser(db, (await auth.redeemLoginToken(db, token!))!))!;
    expect(await runInvite(url, "off")).toContain("invitación: 1.");
    expect(hasAccess(user)).toBe(true);
    // Coming back later, without the invite, changes nothing.
    const again = (await signIn("beto@example.com")).user;
    expect(again.id).toBe(user.id);
    expect(hasAccess(again)).toBe(true);
    expect(hasAccess((await signIn("caro@example.com")).user)).toBe(false);
    vi.unstubAllEnvs();
  });
});

test("the database rejects values that do not fit, even on a permissive server", async () => {
  await expect(db.insert(t.users).values({ email: `${"a".repeat(300)}@example.com` })).rejects.toThrow();
});

describe("documents", () => {
  const upload = async (userId: string, bytes?: Buffer) =>
    docs.createFromFile(db, userId, { bytes: bytes ?? (await invoicePdf(qrText())), name: "marzo.pdf", category: "rent" }, key);

  test("an uploaded invoice is read, and stored encrypted", async () => {
    const { user } = await signIn("ana@example.com");
    const pdf = await invoicePdf(qrText());
    const result = await upload(user.id, pdf);
    if ("error" in result) throw new Error(result.error);
    expect(result.read).toBe(true);
    const [doc] = await docs.listDocuments(db, user.id);
    expect(doc).toMatchObject({ status: "ready", source: "qr", amount: 900000, periodMonth: 3 });
    const [stored] = await db.select().from(t.documentFiles);
    expect(stored.content.includes("%PDF")).toBe(false);
    expect((await docs.getFile(db, user.id, result.id, key))!.bytes.equals(pdf)).toBe(true);
  });
  test("nobody can see, change or delete someone else's documents", async () => {
    const ana = (await signIn("ana@example.com")).user;
    const beto = (await signIn("beto@example.com")).user;
    const result = await upload(ana.id);
    if ("error" in result) throw new Error(result.error);
    const [before] = await docs.listDocuments(db, ana.id);
    expect(await docs.listDocuments(db, beto.id)).toEqual([]);
    expect(await docs.getDocument(db, beto.id, result.id)).toBeNull();
    expect(await docs.getFile(db, beto.id, result.id, key)).toBeNull();
    expect(await docs.saveDocument(db, beto.id, result.id, { ...before, amount: 1 })).toBeNull();
    await docs.deleteDocument(db, beto.id, result.id);
    expect(await docs.listDocuments(db, ana.id)).toEqual([before]);
  });
  test("the same invoice twice counts once", async () => {
    const { user } = await signIn("ana@example.com");
    await upload(user.id);
    await upload(user.id);
    expect((await docs.listDocuments(db, user.id)).map((d) => d.status)).toEqual(["ready", "excluded"]);
  });
  test("remembers that the person corrected what the QR said", async () => {
    const { user } = await signIn("ana@example.com");
    await upload(user.id);
    const [doc] = await docs.listDocuments(db, user.id);
    expect((await docs.saveDocument(db, user.id, doc.id, { ...doc, periodMonth: 4 }))!.source).toBe("qr");
    expect((await docs.saveDocument(db, user.id, doc.id, { ...doc, amount: 850000 }))!.source).toBe("qr-edited");
  });
  test("marking as loaded lasts until the data changes", async () => {
    const ana = (await signIn("ana@example.com")).user;
    const beto = (await signIn("beto@example.com")).user;
    await upload(ana.id);
    const loaded = async () => (await docs.listDocuments(db, ana.id))[0].loaded;
    const [doc] = await docs.listDocuments(db, ana.id);
    expect(doc).not.toHaveProperty("loadedAs");
    expect(doc.loaded).toBe("no");
    await docs.markLoaded(db, beto.id, [doc.id], true);
    expect(await loaded()).toBe("no");
    await docs.markLoaded(db, ana.id, [doc.id], true);
    expect(await loaded()).toBe("yes");
    await docs.saveDocument(db, ana.id, doc.id, { ...doc, amount: 850000 });
    expect(await loaded()).toBe("changed");
    await docs.saveDocument(db, ana.id, doc.id, doc);
    expect(await loaded()).toBe("yes");
    await docs.markLoaded(db, ana.id, [doc.id], false);
    expect(await loaded()).toBe("no");
  });
  test("the backup has the summary and the original files, only of its owner", async () => {
    const ana = (await signIn("ana@example.com")).user;
    const beto = (await signIn("beto@example.com")).user;
    const pdf = await invoicePdf(qrText());
    await upload(ana.id, pdf);
    await upload(ana.id, await invoicePdf(qrText({ nroCmp: 1285, fecha: "2026-04-05", importe: 912345.6 })));
    await upload(ana.id, pdf); // a duplicate does not count, so it stays out
    await upload(beto.id, await invoicePdf(qrText({ nroCmp: 99 })));
    const zip = unzipSync(new Uint8Array(await new Response(await createBackup(db, ana.id, key)).arrayBuffer()));
    expect(Object.keys(zip)).toEqual([
      "resumen.csv",
      "alquiler/03-marzo-20123456786-00003-00001284.pdf",
      "alquiler/04-abril-20123456786-00003-00001285.pdf",
    ]);
    expect(Buffer.from(zip["alquiler/03-marzo-20123456786-00003-00001284.pdf"]).equals(pdf)).toBe(true);
    const lines = strFromU8(zip["resumen.csv"]).trim().split("\r\n");
    expect(lines).toHaveLength(3);
    expect(lines[2]).toBe("Alquiler;;abril;20-12345678-6;Factura C;00003-00001285;05/04/2026;912345,60;No;alquiler/04-abril-20123456786-00003-00001285.pdf");
  });
  test("rejects other files and big ones", async () => {
    const { user } = await signIn("ana@example.com");
    expect(await upload(user.id, Buffer.from("<html>"))).toEqual({ error: "bad-type" });
    expect(await upload(user.id, Buffer.alloc(docs.MAX_FILE_BYTES + 1))).toEqual({ error: "too-big" });
  });
  test("deleting the account removes everything", async () => {
    const ana = await signIn("ana@example.com");
    const beto = await signIn("beto@example.com");
    await upload(ana.user.id);
    await upload(beto.user.id);
    await auth.deleteAccount(db, ana.user);
    expect(await auth.findSessionUser(db, ana.session)).toBeNull();
    expect(await db.select().from(t.documents).where(eq(t.documents.userId, ana.user.id))).toHaveLength(0);
    expect(await db.select().from(t.documentFiles)).toHaveLength(1);
    expect(await db.select().from(t.loginTokens).where(eq(t.loginTokens.email, "ana@example.com"))).toHaveLength(0);
  });
});

describe("waitlist", () => {
  const LANDING = "https://landing.example.com";
  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", inject("databaseUrl"));
    vi.stubEnv("LANDING_ORIGIN", LANDING);
  });
  afterEach(() => { vi.unstubAllEnvs(); });

  const request = (method: string, body?: unknown, origin = LANDING) =>
    new Request("https://app.example.com/api/lista-de-espera", {
      method,
      headers: { origin, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  const listed = async () => (await db.select().from(t.waitlist)).map((row) => row.email).sort();
  test("leaving removes only that address, however it is typed", async () => {
    for (const email of ["ana@example.com", "beto@example.com"]) expect((await POST(request("POST", { email }))).status).toBe(201);
    expect((await DELETE(request("DELETE", { email: "  Ana@Example.com " }))).status).toBe(200);
    expect(await listed()).toEqual(["beto@example.com"]);
  });
  test("the answer does not reveal who is on the list", async () => {
    await POST(request("POST", { email: "ana@example.com" }));
    const answers = [];
    for (const email of ["ana@example.com", "nadie@example.com"]) {
      const response = await DELETE(request("DELETE", { email }));
      answers.push([response.status, await response.json()]);
    }
    expect(answers[0]).toEqual(answers[1]);
  });
  test("someone who left can join again", async () => {
    await POST(request("POST", { email: "ana@example.com" }));
    await DELETE(request("DELETE", { email: "ana@example.com" }));
    await POST(request("POST", { email: "ana@example.com" }));
    expect(await listed()).toEqual(["ana@example.com"]);
  });
  test("a request without a valid address removes nothing", async () => {
    await POST(request("POST", { email: "ana@example.com" }));
    for (const body of [undefined, {}, { email: "" }, { email: "ana@" }, { email: "%" }, { email: ["ana@example.com"] }])
      expect((await DELETE(request("DELETE", body))).status).toBe(400);
    expect(await listed()).toEqual(["ana@example.com"]);
  });
  test("many sign-ups do not block leaving, and leaving has its own limit", async () => {
    await POST(request("POST", { email: "ana@example.com" }));
    for (let i = 0; i < 9; i++) await POST(request("POST", { email: `p${i}@example.com` }));
    expect((await POST(request("POST", { email: "tarde@example.com" }))).status).toBe(429);
    for (let i = 0; i < 10; i++) expect((await DELETE(request("DELETE", { email: `p${i}@example.com` }))).status).toBe(200);
    expect((await DELETE(request("DELETE", { email: "ana@example.com" }))).status).toBe(429);
    expect(await listed()).toEqual(["ana@example.com"]);
  });
  test("only the landing gets permission to call from another site", async () => {
    const allowed = OPTIONS(request("OPTIONS"));
    expect(allowed.headers.get("Access-Control-Allow-Origin")).toBe(LANDING);
    expect(allowed.headers.get("Access-Control-Allow-Methods")).toContain("DELETE");
    expect(OPTIONS(request("OPTIONS", undefined, "https://otro.example.com")).headers.get("Access-Control-Allow-Origin")).toBeNull();
  });
});
