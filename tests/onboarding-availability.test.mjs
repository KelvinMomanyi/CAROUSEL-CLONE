import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  loadOnboarding, OnboardingError, optionalOnboarding, validateOnboardingChoice,
} from "../app/utils/onboarding.server.js";
import { createThemeEditorLink } from "../app/utils/theme-editor.js";
import { liveBlockHandles } from "../app/utils/component-library.js";
import { logServerError } from "../app/utils/server-errors.server.js";

const choice = { layout: "carousel_slider", template: "index", themeId: "current" };
const missingTable = () => Object.assign(new Error("private-query-and-token-must-not-be-logged"), { code: "P2021" });

function indexLoader(overrides = {}) {
  const source = readFileSync(new URL("../app/routes/app._index.jsx", import.meta.url), "utf8");
  const start = source.indexOf("export const loader =");
  const loader = source.slice(start, source.indexOf("\n};", start) + 4).replace(/^export /, "");
  const services = {
    requireBilling: async () => ({ session: { shop: "one.myshopify.com" }, shop: { installDate: new Date() }, billing: { hasProAccess: false } }),
    loadOnboarding: async () => { throw missingTable(); }, optionalOnboarding,
    hasPremiumFeatureAccess: () => false, getBillingConfig: () => ({ trialDays: 7 }),
    ...overrides,
  };
  return new Function(...Object.keys(services), `${loader}\nreturn loader;`)(...Object.values(services));
}

function onboardingAction(update) {
  const source = readFileSync(new URL("../app/routes/app.onboarding.jsx", import.meta.url), "utf8")
    .replace(/^import[\s\S]*?;\r?\n/gm, "").replace(/^export /gm, "");
  const services = {
    requireBilling: async () => ({ session: { shop: "one.myshopify.com" }, billing: { hasProAccess: false } }),
    updateOnboarding: update, OnboardingError, optionalOnboarding, validateOnboardingChoice,
    logServerError, liveBlockHandles, createThemeEditorLink,
  };
  return new Function(...Object.keys(services), `${source}\nreturn action;`)(...Object.values(services));
}

const request = (fields) => new Request("https://app.example.test/app/onboarding", { method: "POST", body: new URLSearchParams(fields) });

test("missing onboarding tables and old generated clients leave the authenticated library available", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const result = await indexLoader()({ request: new Request("https://app.example.test/app") });
  assert.equal(result.shop, "one.myshopify.com");
  assert.equal(result.onboarding, null);
  assert.equal(log.mock.calls[0].arguments[1].code, "P2021");
  assert.ok(!JSON.stringify(log.mock.calls).includes("private-query-and-token"));

  const oldClient = { $transaction: () => { throw new Error("Must check client before querying"); } };
  const oldResult = await indexLoader({ loadOnboarding: (shop, installedAt) => loadOnboarding(shop, installedAt, oldClient) })({ request: new Request("https://app.example.test/app") });
  assert.equal(oldResult.onboarding, null);
  assert.equal(log.mock.calls.at(-1).arguments[1].code, "ONBOARDING_CLIENT_OUTDATED");
});

test("authentication and core database errors still propagate instead of granting access", async () => {
  const error = Object.assign(new Error("Database credentials invalid"), { code: "P1000" });
  const loader = indexLoader({ requireBilling: async () => { throw error; } });
  await assert.rejects(loader({ request: new Request("https://app.example.test/app") }), (actual) => actual === error);
  await assert.rejects(optionalOnboarding("test", async () => { throw new Response(null, { status: 401 }); }), (actual) => actual.status === 401);
});

test("a validated editor handoff works during storage failure but locked or invalid choices stay blocked", async (t) => {
  t.mock.method(console, "error", () => {});
  let calls = 0;
  for (const error of [missingTable(), new OnboardingError("Reload the app to start setup.")]) {
    const action = onboardingAction(async () => { calls++; throw error; });
    const response = await action({ request: request({ ...choice, intent: "open_editor" }) });
    assert.equal(response.status, 200);
    const target = new URL((await response.json()).editorUrl);
    assert.equal(target.host, "one.myshopify.com");
    assert.equal(target.pathname, "/admin/themes/current/editor");
    assert.ok(target.searchParams.get("addAppBlockId").endsWith("/slider"));
    for (const fields of [{ ...choice, layout: "shoppable_gallery" }, { ...choice, layout: "unknown" }, { ...choice, themeId: "https://evil.test" }]) {
      const blocked = await action({ request: request({ ...fields, intent: "open_editor" }) });
      assert.equal(blocked.status, 400);
    }
  }
  assert.equal(calls, 2);
});

test("failed setup writes report a retryable error and never claim progress was saved", async (t) => {
  t.mock.method(console, "error", () => {});
  const response = await onboardingAction(async () => { throw missingTable(); })({ request: request({ intent: "confirm_saved" }) });
  assert.equal(response.status, 503);
  const body = await response.json();
  assert.match(body.error, /couldn't save/);
  assert.equal(body.progress, undefined);
});

test("server diagnostics identify the database problem without logging signed URLs or error messages", (t) => {
  const log = t.mock.method(console, "error", () => {});
  logServerError("request", missingTable(), new Request("https://app.example.test/app?id_token=private-token&session=private-session"));
  const details = log.mock.calls[0].arguments[1];
  assert.equal(details.path, "/app");
  assert.match(details.reason, /migrations/);
  const output = JSON.stringify(log.mock.calls);
  for (const secret of ["private-token", "private-session", "private-query-and-token"]) assert.ok(!output.includes(secret));
});
