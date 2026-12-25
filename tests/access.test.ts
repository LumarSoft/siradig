import { afterEach, expect, test, vi } from "vitest";
import { canLogIn, isPrivate } from "@/server/access";
import { sendLoginLink } from "@/server/mail";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

test("only the people on the list can log in", () => {
  const list = " Ana@example.com , @lumarsoft.com";
  expect(canLogIn("ana@example.com", list, true)).toBe(true);
  expect(canLogIn("beto@lumarsoft.com", list, true)).toBe(true);
  for (const email of ["beto@example.com", "ana@example.com.ar", "x@lumarsoft.com.evil.com", "x@notlumarsoft.com"])
    expect(canLogIn(email, list, true)).toBe(false);
});
test("an empty list closes production and leaves development open", () => {
  expect(canLogIn("ana@example.com", "", true)).toBe(false);
  expect(canLogIn("ana@example.com", undefined, true)).toBe(false);
  expect(canLogIn("ana@example.com", undefined, false)).toBe(true);
  expect(canLogIn("ana@example.com", "*", true)).toBe(true);
});
test("knows when a new person needs an invite", () => {
  expect(isPrivate("ana@example.com", true)).toBe(true);
  expect(isPrivate("", true)).toBe(true);
  expect(isPrivate("ana@example.com, *", true)).toBe(false);
  expect(isPrivate("", false)).toBe(false);
});
test("sends the link through the provider, and fails loudly", async () => {
  vi.stubEnv("RESEND_API_KEY", "test-key");
  vi.stubEnv("MAIL_FROM", "entrar@example.com");
  const send = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", send);
  await sendLoginLink("ana@example.com", "https://app.example.com/entrar/abc");
  const body = JSON.parse(send.mock.calls[0][1].body);
  expect(body.to).toEqual(["ana@example.com"]);
  expect(body.text).toContain("https://app.example.com/entrar/abc");
  send.mockResolvedValue(new Response("ana@example.com is not valid", { status: 403 }));
  await expect(sendLoginLink("ana@example.com", "x")).rejects.toThrow(/^The email provider answered 403$/);
});
