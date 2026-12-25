import {
  bigint,
  boolean,
  customType,
  date,
  datetime,
  decimal,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  smallint,
  varchar,
} from "drizzle-orm/mysql-core";

/**
 * Text compared byte by byte. MySQL's default collations treat "a", "A" and "á"
 * as equal, which would let one email address match somebody else's account.
 */
const exact = (length: number) =>
  customType<{ data: string }>({ dataType: () => `varchar(${length}) character set ascii collate ascii_bin` });

const uuid = exact(36);
const hash = exact(64);
const email = exact(254);

const mediumblob = customType<{ data: Buffer }>({ dataType: () => "mediumblob" });

/** Always UTC. Dates are set by the app, not by the server's clock. */
const moment = (name: string) => datetime(name, { mode: "date", fsp: 3 });
const createdAt = () => moment("created_at").notNull().$defaultFn(() => new Date());
const id = () => uuid("id").primaryKey().$defaultFn(() => crypto.randomUUID());

export const users = mysqlTable("users", {
  id: id(),
  email: email("email").notNull().unique(),
  // Which wording of the data consent was accepted, and when. Null until accepted.
  dataConsentVersion: varchar("data_consent_version", { length: 32 }),
  dataConsentAt: moment("data_consent_at"),
  /** Set when the account came in with an invite link instead of being on the list. */
  invitedAt: moment("invited_at"),
  createdAt: createdAt(),
});

/** One-time login links. Only the hash of the token is stored. */
export const loginTokens = mysqlTable(
  "login_tokens",
  {
    tokenHash: hash("token_hash").primaryKey(),
    email: email("email").notNull(),
    expiresAt: moment("expires_at").notNull(),
    usedAt: moment("used_at"),
    invited: boolean("invited").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("login_tokens_expires_idx").on(t.expiresAt), index("login_tokens_email_idx").on(t.email)],
);

/** Links that let people in without being on the list. Only the hash of the code is stored. */
export const invites = mysqlTable("invites", {
  codeHash: hash("code_hash").primaryKey(),
  createdAt: createdAt(),
  closedAt: moment("closed_at"),
});

export const sessions = mysqlTable(
  "sessions",
  {
    tokenHash: hash("token_hash").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: moment("expires_at").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId), index("sessions_expires_idx").on(t.expiresAt)],
);

export const profiles = mysqlTable("profiles", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  monthlyGross: bigint("monthly_gross", { mode: "number" }).notNull(),
  spouse: boolean("spouse").notNull(),
  children: smallint("children").notNull(),
  /** Optional. Only used to check that invoices are in the user's name. */
  cuil: varchar("cuil", { length: 11 }),
  paysRent: boolean("pays_rent").notNull(),
  ownsProperty: boolean("owns_property").notNull(),
  paysHealth: boolean("pays_health").notNull(),
  paysEducation: boolean("pays_education").notNull(),
  paysDomestic: boolean("pays_domestic").notNull(),
  updatedAt: moment("updated_at").notNull(),
});

export const documents = mysqlTable(
  "documents",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    category: mysqlEnum("category", ["rent", "health", "education", "domestic"]).notNull(),
    /** Which half of education or domestic work it is. Null for the other two. */
    kind: mysqlEnum("kind", ["services", "tools", "salary", "contribution"]),
    /** Where the data came from: the invoice QR, the QR and then corrected, or typed. */
    source: mysqlEnum("source", ["qr", "qr-edited", "manual"]).notNull(),
    issuerCuit: varchar("issuer_cuit", { length: 11 }),
    receiptType: int("receipt_type"),
    pointOfSale: int("point_of_sale"),
    receiptNumber: int("receipt_number"),
    issueDate: date("issue_date", { mode: "string" }),
    /** Month of 2026 the expense belongs to, 1 to 12. */
    periodMonth: smallint("period_month"),
    amount: decimal("amount", { precision: 14, scale: 2, mode: "number" }),
    currency: varchar("currency", { length: 8 }),
    receiverDocType: int("receiver_doc_type"),
    receiverDoc: varchar("receiver_doc", { length: 20 }),
    fileName: varchar("file_name", { length: 255 }),
    fileType: varchar("file_type", { length: 32 }),
    /** Set when the user says the data is right. */
    confirmedAt: moment("confirmed_at"),
    /** Fingerprint of the data the person copied to SiRADIG. If it no longer matches, the data changed since. */
    loadedAs: hash("loaded_as"),
    createdAt: createdAt(),
  },
  (t) => [index("documents_user_idx").on(t.userId)],
);

/** File contents, encrypted by the app. Kept apart so listings never load them. */
export const documentFiles = mysqlTable("document_files", {
  documentId: uuid("document_id")
    .primaryKey()
    .references(() => documents.id, { onDelete: "cascade" }),
  content: mediumblob("content").notNull(),
});

export const waitlist = mysqlTable("waitlist", {
  email: email("email").primaryKey(),
  createdAt: createdAt(),
});

/** Fixed-window counters. Keys are hashed, so no raw IP or email is kept. */
export const rateLimits = mysqlTable(
  "rate_limits",
  {
    key: hash("id").primaryKey(),
    count: int("hits").notNull(),
    resetAt: moment("reset_at").notNull(),
  },
  (t) => [index("rate_limits_reset_idx").on(t.resetAt)],
);

export type User = typeof users.$inferSelect;
export type Profile = typeof profiles.$inferSelect;
export type DocumentRow = typeof documents.$inferSelect;
