/**
 * The session cookie is an HMAC-signed bearer. These tests assert the properties
 * that matter for security: unforgeable, tamper-evident, expiring.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { seal, unseal, sign } from "../src/server/cookie-codec";

const base = {
  sub: "user_1",
  email: "owner@assistlink.app",
  name: "Amara Banda",
  at: "provider-access-token",
  rt: "provider-refresh-token",
  at_exp: Date.now() + 3_600_000,
  exp: Date.now() + 60_000,
  demo: true,
};

test("a valid payload round-trips", () => {
  const cookie = seal(base);
  const decoded = unseal(cookie);
  assert.equal(decoded?.sub, base.sub);
  assert.equal(decoded?.email, base.email);
  assert.equal(decoded?.demo, true);
});

test("an altered payload is rejected", () => {
  const cookie = seal(base);
  const [body, mac] = cookie.split(".");
  const parsed = JSON.parse(Buffer.from(body, "base64url").toString());
  parsed.sub = "attacker";
  const forgedBody = Buffer.from(JSON.stringify(parsed)).toString("base64url");
  // Keeping the original MAC must not validate a changed body.
  assert.equal(unseal(`${forgedBody}.${mac}`), null);
});

test("an altered signature is rejected", () => {
  const cookie = seal(base);
  const [body] = cookie.split(".");
  assert.equal(unseal(`${body}.${"A".repeat(43)}`), null);
});

test("an expired payload is rejected even with a valid signature", () => {
  const expired = { ...base, exp: Date.now() - 1000 };
  const cookie = seal(expired);
  assert.equal(unseal(cookie), null);
});

test("missing or malformed cookies do not throw", () => {
  assert.equal(unseal(undefined), null);
  assert.equal(unseal(""), null);
  assert.equal(unseal("no-dot"), null);
  assert.equal(unseal("a.b.c"), null);
  assert.equal(unseal("...."), null);
});

test("the signature is deterministic for the same body", () => {
  const body = Buffer.from("payload").toString("base64url");
  assert.equal(sign(body), sign(body));
  assert.notEqual(sign(body), sign(`${body}x`));
});

test("two seals of the same payload are byte-identical", () => {
  // No nonce in the envelope: equality matters because refresh rewrites it.
  assert.equal(seal(base), seal(base));
});

import { safeNext } from "../src/lib/redirects";

test("safeNext allows only same-origin paths", () => {
  assert.equal(safeNext("/sessions/join"), "/sessions/join");
  assert.equal(safeNext("/dashboard?tab=files"), "/dashboard?tab=files");
  assert.equal(safeNext("/a/b/c"), "/a/b/c");
});

test("safeNext blocks open-redirect shapes", () => {
  for (const raw of [
    "//evil.com",
    "///evil.com",
    "https://evil.com",
    "javascript:alert(1)",
    "/\\evil.com",
    "\\\\evil.com",
    " /dashboard",
    "/dash board",
    "",
    null,
    undefined,
    42,
  ]) {
    assert.equal(safeNext(raw), "/dashboard", `expected block for ${String(raw)}`);
  }
});

test("safeNext caps absurdly long targets", () => {
  assert.equal(safeNext("/" + "a".repeat(1000)).length, 300);
});
