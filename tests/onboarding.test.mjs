import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  ensureOnboarding, loadOnboarding, recordFirstStorefrontImpression,
  recordOnboardingInstall, recordOnboardingUninstall, transitionOnboarding, updateOnboarding,
  redactOnboarding, OnboardingError,
  optionalOnboarding, validateOnboardingChoice,
} from "../app/utils/onboarding.server.js";
import { createStorefrontLink, createThemeEditorLink, getThemeId } from "../app/utils/theme-editor.js";
import { liveBlockHandles } from "../app/utils/component-library.js";
import { archiveCounts, mergeArchivedSummaries, summarizeOnboarding } from "../app/utils/onboarding-summary.js";
import { logServerError } from "../app/utils/server-errors.server.js";

function database() {
  const rows = new Map();
  const events = new Map();
  const summaries = new Map();
  let pending = Promise.resolve();
  const defaults = (shop) => ({
    shop, installationId: randomUUID(), installedAt: new Date(), layout: "carousel_slider",
    template: "index", themeId: "current", previewPath: "/", chosenAt: null, editorOpenedAt: null,
    contentConfirmedAt: null, savedAt: null, previewOpenedAt: null, completedAt: null,
    firstStorefrontAt: null, dismissedAt: null, uninstalledAt: null, updatedAt: new Date(),
  });
  const db = {
    rows, events, summaries,
    $queryRaw: async () => [],
    onboardingProgress: {
      async deleteMany({ where }) { rows.delete(where.shop); },
      async upsert({ where, create, update }) {
        const row = rows.get(where.shop);
        const next = row ? { ...row, ...update } : { ...defaults(create.shop), ...create };
        rows.set(where.shop, next);
        return structuredClone(next);
      },
      async findUnique({ where }) { return structuredClone(rows.get(where.shop) || null); },
      async update({ where, data }) {
        assert.ok(rows.has(where.shop));
        const next = { ...rows.get(where.shop), ...data, updatedAt: new Date() };
        rows.set(where.shop, next);
        return structuredClone(next);
      },
      async updateMany({ where, data }) {
        const row = rows.get(where.shop);
        if (!row || !Object.entries(where).every(([key, value]) => row[key] === value)) return { count: 0 };
        await this.update({ where, data });
        return { count: 1 };
      },
    },
    onboardingEvent: {
      async findMany({ where }) { return structuredClone([...events.values()].filter((item) => item.shop === where.shop)); },
      async deleteMany({ where }) {
        for (const [key, event] of events) if (event.shop === where.shop) events.delete(key);
      },
      async upsert({ where, create }) {
        const { installationId, eventType } = where.installationId_eventType;
        const key = `${installationId}:${eventType}`;
        if (!events.has(key)) events.set(key, structuredClone(create));
        return events.get(key);
      },
    },
    onboardingCohortSummary: {
      async upsert({ where, create }) {
        const key = where.date.toISOString();
        if (!summaries.has(key)) summaries.set(key, structuredClone(create));
        return summaries.get(key);
      },
      async findUnique({ where }) { return structuredClone(summaries.get(where.date.toISOString())); },
      async update({ where, data }) { summaries.set(where.date.toISOString(), { date: where.date, ...structuredClone(data) }); },
    },
    $transaction(callback) {
      const result = pending.then(async () => {
        const oldRows = structuredClone(rows);
        const oldEvents = structuredClone(events);
        const oldSummaries = structuredClone(summaries);
        try { return await callback(db); }
        catch (error) {
          rows.clear(); events.clear(); summaries.clear();
          oldRows.forEach((value, key) => rows.set(key, value));
          oldEvents.forEach((value, key) => events.set(key, value));
          oldSummaries.forEach((value, key) => summaries.set(key, value));
          throw error;
        }
      });
      pending = result.catch(() => {});
      return result;
    },
  };
  return db;
}

const choices = { layout: "carousel_slider", template: "index", themeId: "current" };

test("the guide resumes per store, survives refresh, and never completes on editor handoff", async () => {
  const db = database();
  await recordOnboardingInstall("one.myshopify.com", new Date("2026-12-03"), db);
  await loadOnboarding("one.myshopify.com", null, db);
  await updateOnboarding("one.myshopify.com", "choose", choices, false, db);
  const opened = await updateOnboarding("one.myshopify.com", "open_editor", choices, false, db);
  assert.ok(opened.editorOpenedAt);
  assert.equal(opened.contentConfirmedAt, null);
  assert.equal(opened.completedAt, null);
  const resumed = await loadOnboarding("one.myshopify.com", null, db);
  assert.equal(resumed.installationId, opened.installationId);
  assert.deepEqual(resumed.editorOpenedAt, opened.editorOpenedAt);
  assert.equal([...db.events.values()].filter((event) => event.eventType === "guide_viewed").length, 1);
  assert.equal((await ensureOnboarding("two.myshopify.com", null, db)).editorOpenedAt, null);
});

test("milestones enforce content, saving, preview, and explicit merchant confirmation in order", async () => {
  const db = database();
  const shop = "one.myshopify.com";
  await ensureOnboarding(shop, null, db);
  for (const intent of ["confirm_content", "confirm_saved", "open_preview", "confirm_setup"]) {
    await assert.rejects(updateOnboarding(shop, intent, { previewPath: "/", confirmed: "yes" }, false, db));
  }
  await updateOnboarding(shop, "open_editor", choices, false, db);
  await updateOnboarding(shop, "confirm_content", {}, false, db);
  await updateOnboarding(shop, "confirm_saved", {}, false, db);
  await updateOnboarding(shop, "open_preview", { previewPath: "/" }, false, db);
  await assert.rejects(updateOnboarding(shop, "confirm_setup", {}, false, db));
  const done = await updateOnboarding(shop, "confirm_setup", { confirmed: "yes" }, false, db);
  assert.ok(done.completedAt);
  assert.equal(done.firstStorefrontAt, null);
  await Promise.all([1, 2].map(() => updateOnboarding(shop, "confirm_setup", { confirmed: "yes" }, false, db)));
  assert.equal([...db.events.values()].filter((event) => event.eventType === "setup_confirmed").length, 1);
  await updateOnboarding(shop, "dismiss", {}, false, db);
  assert.ok((await loadOnboarding(shop, null, db)).dismissedAt);
  assert.equal((await updateOnboarding(shop, "restore", {}, false, db)).dismissedAt, null);
});

test("changing a layout, page or theme resets dependent confirmations and rejects locked layouts", async () => {
  const db = database();
  const current = await ensureOnboarding("one.myshopify.com", null, db);
  const ready = { ...current, chosenAt: new Date(), editorOpenedAt: new Date(), contentConfirmedAt: new Date(), savedAt: new Date(), previewOpenedAt: new Date(), completedAt: new Date() };
  assert.throws(() => transitionOnboarding(ready, "choose", { ...choices, layout: "shoppable_gallery" }, false), /free layout/);
  assert.throws(() => transitionOnboarding(ready, "choose", { ...choices, layout: "untrusted" }, true), /Choose a layout/);
  assert.throws(() => transitionOnboarding(ready, "choose", { ...choices, themeId: "javascript:alert(1)" }, true));
  for (const fields of [{ ...choices, layout: "shoppable_gallery" }, { ...choices, template: "product" }, { ...choices, themeId: "123" }]) {
    const { data } = transitionOnboarding(ready, "choose", fields, true);
    for (const key of ["editorOpenedAt", "contentConfirmedAt", "savedAt", "previewOpenedAt", "completedAt"]) assert.equal(data[key], null);
  }
});

test("only live impressions are observed; retries do not duplicate the milestone", async () => {
  const db = database();
  const shop = "one.myshopify.com";
  await ensureOnboarding(shop, null, db);
  for (const surface of ["unknown", "preview"]) await recordFirstStorefrontImpression(shop, [{ eventType: "impression", surface }], db);
  assert.equal(db.rows.get(shop).firstStorefrontAt, null);
  await recordFirstStorefrontImpression(shop, [{ eventType: "click", surface: "live" }], db);
  assert.equal(db.rows.get(shop).firstStorefrontAt, null);
  await Promise.all([1, 2].map(() => recordFirstStorefrontImpression(shop, [{ eventType: "impression", surface: "live" }], db)));
  assert.ok(db.rows.get(shop).firstStorefrontAt);
  assert.equal(db.rows.get(shop).completedAt, null);
  assert.equal([...db.events.values()].filter((event) => event.eventType === "first_storefront_impression").length, 1);
});

test("reinstall starts a new installation while repeated auth and webhook delivery are idempotent", async () => {
  const db = database();
  const shop = "one.myshopify.com";
  const first = await recordOnboardingInstall(shop, new Date("2026-11-01"), db);
  await updateOnboarding(shop, "open_editor", choices, false, db);
  const reauthenticated = await recordOnboardingInstall(shop, new Date(), db);
  assert.equal(reauthenticated.installationId, first.installationId);
  assert.ok(reauthenticated.editorOpenedAt);
  await recordOnboardingUninstall(shop, db);
  await recordOnboardingUninstall(shop, db);
  const next = await recordOnboardingInstall(shop, new Date(), db);
  assert.notEqual(next.installationId, first.installationId);
  assert.equal(next.editorOpenedAt, null);
  assert.equal(next.uninstalledAt, null);
  assert.equal([...db.events.values()].filter((event) => event.eventType === "installed").length, 2);
  assert.equal([...db.events.values()].filter((event) => event.eventType === "uninstalled").length, 1);
});

test("storefront preview URLs stay on the authenticated shop and match the chosen page type", () => {
  assert.equal(getThemeId("current"), "current");
  const args = { shop: "one.myshopify.com", themeId: "123", template: "product", previewPath: "/products/a-hat" };
  assert.equal(createStorefrontLink(args), "https://one.myshopify.com/products/a-hat?preview_theme_id=123");
  for (const previewPath of ["https://evil.example", "//evil.example", "/collections/wrong", "/products/../admin", "/products/hat?redirect=evil"]) {
    assert.equal(createStorefrontLink({ ...args, previewPath }), null);
  }
  assert.equal(createStorefrontLink({ ...args, shop: "evil.example" }), null);
});

test("funnel reporting separates reinstallation cohorts, setup confirmation, and uninstall timing", () => {
  const event = (installationId, eventType, createdAt) => ({ installationId, eventType, createdAt });
  const events = [
    event("old", "installed", "2026-01-01"), event("old", "uninstalled", "2026-12-03"),
    event("one", "installed", "2026-12-01T00:00:00Z"), event("one", "guide_viewed", "2026-12-01T00:01:00Z"),
    event("one", "setup_confirmed", "2026-12-01T00:10:00Z"), event("one", "uninstalled", "2026-12-01T00:30:00Z"),
    event("two", "installed", "2026-12-01T00:00:00Z"), event("two", "editor_opened", "2026-12-01T00:05:00Z"),
    event("two", "uninstalled", "2026-12-02T01:00:00Z"),
  ];
  const report = summarizeOnboarding(events, new Date("2026-12-01"));
  assert.equal(report.installations, 2);
  assert.equal(report.funnel.find((row) => row.eventType === "setup_confirmed").percent, 50);
  assert.equal(report.uninstalls.beforeSetup, 1);
  assert.equal(report.uninstalls.afterSetup, 1);
  assert.equal(report.uninstalls.withinHour, 1);
  assert.equal(report.uninstalls.withinWeek, 1);
  assert.equal(summarizeOnboarding([], new Date()).installations, 0);
});

test("shop deletion preserves anonymous funnel totals without identifiers or double counting", async () => {
  const db = database();
  const shop = "one.myshopify.com";
  await recordOnboardingInstall(shop, new Date(), db);
  await loadOnboarding(shop, null, db);
  await recordOnboardingUninstall(shop, db);
  await recordOnboardingInstall("two.myshopify.com", new Date(), db);
  const since = new Date("2026-01-01");
  const before = summarizeOnboarding([...db.events.values()], since);
  await db.$transaction(tx => redactOnboarding(shop, tx));
  assert.equal(db.rows.has(shop), false);
  assert.ok([...db.events.values()].every(event => event.shop !== shop));
  assert.ok(db.rows.has("two.myshopify.com"));
  const serialized = JSON.stringify([...db.summaries.values()]);
  assert.ok(!serialized.includes(shop));
  assert.ok(!serialized.includes("installationId"));
  assert.ok(!serialized.includes("themeId"));
  for (const item of db.summaries.values()) assert.ok(Object.values(item.counts).every(Number.isInteger));
  let after = mergeArchivedSummaries(summarizeOnboarding([...db.events.values()], since), [...db.summaries.values()]);
  assert.deepEqual(after, before);
  await db.$transaction(tx => redactOnboarding(shop, tx));
  after = mergeArchivedSummaries(summarizeOnboarding([...db.events.values()], since), [...db.summaries.values()]);
  assert.deepEqual(after, before);
  assert.equal(archiveCounts(after).uninstall_total, 1);
});

test("the authenticated theme-editor handoff succeeds without a redirect 401 and ignores a forged shop", async () => {
  const source = readFileSync(new URL("../app/routes/app.onboarding.jsx", import.meta.url), "utf8")
    .replace(/^import[\s\S]*?;\r?\n/gm, "").replace(/^export /gm, "");
  const calls = [];
  const bindings = {
    requireBilling: async (request) => {
      if (!request.headers.has("Authorization")) throw new Response(null, { status: 401 });
      return {
        session: { shop: "one.myshopify.com" },
        billing: { hasProAccess: false },
        redirect: (url) => { throw new Response(null, { status: 401, headers: { "X-Shopify-API-Request-Failure-Reauthorize-Url": url } }); },
      };
    },
    updateOnboarding: async (...args) => { calls.push(args); return choices; },
    liveBlockHandles, createThemeEditorLink, OnboardingError, optionalOnboarding, validateOnboardingChoice, logServerError,
  };
  const action = new Function(...Object.keys(bindings), `${source}\nreturn action;`)(...Object.values(bindings));
  const endpoint = "https://app.example/app/onboarding.data";
  const body = new URLSearchParams({ ...choices, intent: "open_editor", shop: "other.myshopify.com" });
  const request = new Request(endpoint, { method: "POST", headers: { Authorization: "Bearer test-token" }, body });
  const response = await action({ request });
  assert.equal(response.status, 200);
  const { editorUrl } = await response.json();
  const target = new URL(editorUrl);
  assert.equal(target.origin, "https://one.myshopify.com");
  assert.equal(target.pathname, "/admin/themes/current/editor");
  assert.equal(target.searchParams.get("template"), choices.template);
  assert.equal(target.searchParams.get("target"), "newAppsSection");
  assert.equal(calls[0][0], "one.myshopify.com");
  assert.equal(calls[0][3], false);
  await assert.rejects(action({ request: new Request(endpoint, { method: "POST", body }) }), error => error.status === 401);
  assert.equal(calls.length, 1);
  assert.equal((await action({ request: new Request("https://app.example/app/onboarding", { method: "DELETE" }) })).status, 405);
});
