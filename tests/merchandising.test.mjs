import assert from "node:assert/strict";
import test from "node:test";
import { getPlacementReport } from "../app/utils/analytics.server.js";
import { normalizeAnalyticsEvent } from "../app/utils/analytics-ingestion.server.js";
import { designFromForm, updateDesigns } from "../app/utils/merchandising.server.js";
import { summarizeOnboarding } from "../app/utils/onboarding-summary.js";
import { addProduct } from "../extensions/carousel-sliders/assets/product-slideshow-cart.js";

const shop = "demo.myshopify.com";

test("placement reporting uses live events with confirmed cart adds and isolates the shop", async () => {
  const now = new Date("2026-12-09T12:00:00Z");
  const row = (placementId, eventType, count) => ({ placementId, blockName: "slider-main", eventType, _count: { _all: count }, _min: { pageUrl: "/" } });
  const db = { carouselEvent: { async groupBy(query) {
    assert.deepEqual(query.where, {
      shop, surface: "live", placementId: { not: null }, createdAt: { gte: new Date("2026-12-02T12:00:00Z") },
      eventType: { in: ["impression", "click", "cart_added"] },
    });
    return [row("1:block-a", "impression", 6), row("1:block-b", "impression", 4), row("1:block-b", "cart_added", 2)];
  } } };
  const result = await getPlacementReport(shop, 7, db, now);
  assert.deepEqual(result.map(item => [item.id, item.impressions, item.cartAdds]), [["1:block-a", 6, 0], ["1:block-b", 4, 2]]);
  assert.equal(normalizeAnalyticsEvent({ type: "cart_added", placementId: "1:block-a", surface: "live" }, shop).placementId, "1:block-a");
  assert.equal(normalizeAnalyticsEvent({ type: "cart_added", placementId: "<example>" }, shop).placementId, null);
});

test("Shopify confirms a cart add before telemetry and a rejected add reports an error only", async t => {
  t.mock.restoreAll();
  const signals = [];
  const message = { textContent: "" };
  const form = { elements: { namedItem: () => ({ value: "12" }) }, querySelector: selector => selector === "[data-product-message]" ? message : null, closest: () => null, dispatchEvent: event => signals.push(event) };
  const button = { disabled: true, setAttribute() {}, removeAttribute() {} };
  const root = { dataset: {}, dispatchEvent() {} };
  const data = new FormData();
  data.set("id", "12");
  const previous = { window: globalThis.window, document: globalThis.document };
  globalThis.window = { location: { assign() {} }, setTimeout: callback => callback() };
  globalThis.document = { querySelector: () => null, getElementById: () => null };
  try {
    const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ message: "Sold out" }, { status: 422 }));
    await addProduct(root, form, button, data);
    assert.equal(message.textContent, "Sold out");
    assert.equal(signals.length, 0);
    fetch.mock.mockImplementation(async () => Response.json({ product_id: 21, variant_id: 12 }));
    await addProduct(root, form, button, data);
    assert.equal(signals[0].type, "carousel:cart-added");
    assert.deepEqual(signals[0].detail, { productId: "21", variantId: "12" });
  } finally {
    Object.assign(globalThis, previous);
  }
});

test("saved designs validate style values and protect updates with Shopify's digest", async () => {
  const design = { name: "Campaign", background: "#ffffff", text: "#171717", gap: 16, radius: 12 };
  const form = new URLSearchParams({ ...design, intent: "save", code: "design-existing", digest: "current" });
  assert.deepEqual(designFromForm(form), design);
  const invalid = new URLSearchParams(form);
  invalid.set("background", "red; display:none");
  assert.equal(designFromForm(invalid), null);
  const admin = { async graphql(query, options) {
    if (query.includes("query CarouselDesigns")) return Response.json({ data: {
      currentAppInstallation: { id: "gid://shopify/AppInstallation/1", metafield: { jsonValue: { "design-existing": design }, compareDigest: "current" } },
    } });
    const { compareDigest, ownerId, value } = options.variables.fields[0];
    assert.equal(compareDigest, "current");
    assert.equal(ownerId, "gid://shopify/AppInstallation/1");
    assert.deepEqual(JSON.parse(value), { "design-existing": design });
    return Response.json({ data: { metafieldsSet: { userErrors: [] } } });
  } };
  assert.deepEqual(await updateDesigns(admin, form), { ok: true, code: "design-existing" });
  form.set("digest", "stale");
  assert.match((await updateDesigns(admin, form)).error, /changed/);
});

test("activation and uninstall rates use installations old enough for their observation window", () => {
  const entries = [
    ["a", "installed", "2026-12-01"], ["a", "first_storefront_impression", "2026-12-01T10:00:00Z"], ["a", "uninstalled", "2026-12-06"],
    ["b", "installed", "2026-12-08T18:00:00Z"], ["b", "first_storefront_impression", "2026-12-08T23:00:00Z"],
  ];
  const report = summarizeOnboarding(entries.map(([installationId, eventType, createdAt]) => ({ installationId, eventType, createdAt })),
    new Date("2026-12-01"), new Date("2026-12-09T09:00:00Z"));
  assert.deepEqual(report.outcomes.published24h, { count: 1, eligible: 1, percent: 100, observed: 2 });
  assert.deepEqual(report.outcomes.uninstalled7d, { count: 1, eligible: 1, percent: 100, observed: 1 });
});
