import {
  bigint,
  boolean,
  customType,
  date,
  index,
  integer,
  numeric,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer; driverData: Uint8Array }>({
  dataType: () => "bytea",
  toDriver: (value) => value,
  fromDriver: (value) => Buffer.from(value),
});

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  // Which wording of the data consent was accepted, and when. Null until accepted.
  dataConsentVersion: text("data_consent_version"),
  dataConsentAt: timestamp("data_consent_at", { withTimezone: true }),
  createdAt: createdAt(),
});

/** One-time login links. Only the hash of the token is stored. */
export const loginTokens = pgTable("login_tokens", {
  tokenHash: text("token_hash").primaryKey(),
  email: text("email").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const sessions = pgTable(
  "sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const profiles = pgTable("profiles", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  monthlyGross: bigint("monthly_gross", { mode: "number" }).notNull(),
  spouse: boolean("spouse").notNull(),
  children: smallint("children").notNull(),
  /** Optional. Only used to check that invoices are in the user's name. */
  cuil: text("cuil"),
  paysRent: boolean("pays_rent").notNull(),
  ownsProperty: boolean("owns_property").notNull(),
  paysHealth: boolean("pays_health").notNull(),
  paysEducation: boolean("pays_education").notNull(),
  paysDomestic: boolean("pays_domestic").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const documents = pgTable(
  "documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    category: text("category", { enum: ["rent", "health", "education", "domestic"] }).notNull(),
    /** Where the data came from: the invoice QR, the QR and then corrected, or typed. */
    source: text("source", { enum: ["qr", "qr-edited", "manual"] }).notNull(),
    issuerCuit: text("issuer_cuit"),
    receiptType: integer("receipt_type"),
    pointOfSale: integer("point_of_sale"),
    receiptNumber: bigint("receipt_number", { mode: "number" }),
    issueDate: date("issue_date", { mode: "string" }),
    /** Month of 2026 the expense belongs to, 1 to 12. */
    periodMonth: smallint("period_month"),
    amount: numeric("amount", { precision: 14, scale: 2, mode: "number" }),
    currency: text("currency"),
    receiverDocType: integer("receiver_doc_type"),
    receiverDoc: text("receiver_doc"),
    fileName: text("file_name"),
    fileType: text("file_type"),
    /** Set when the user says the data is right. Cleared by any later change. */
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("documents_user_idx").on(t.userId)],
);

/** File contents, encrypted by the app. Kept apart so listings never load them. */
export const documentFiles = pgTable("document_files", {
  documentId: uuid("document_id")
    .primaryKey()
    .references(() => documents.id, { onDelete: "cascade" }),
  content: bytea("content").notNull(),
});

export const waitlist = pgTable("waitlist", {
  email: text("email").primaryKey(),
  createdAt: createdAt(),
});

/** Fixed-window counters. Keys are hashed, so no raw IP or email is kept. */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
});

export type User = typeof users.$inferSelect;
export type Profile = typeof profiles.$inferSelect;
export type DocumentRow = typeof documents.$inferSelect;
