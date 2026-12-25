import { expect, test } from "vitest";
import { connectionOptions } from "@/server/connection.mjs";

test("remote databases are always encrypted and verified", () => {
  expect(connectionOptions("mysql://u:p@db.example.com:3306/siradig").ssl).toMatchObject({ rejectUnauthorized: true, minVersion: "TLSv1.2" });
  expect(connectionOptions("mysql://root@127.0.0.1:3306/siradig").ssl).toBeUndefined();
  expect(() => connectionOptions(undefined)).toThrow(/DATABASE_URL/);
});
