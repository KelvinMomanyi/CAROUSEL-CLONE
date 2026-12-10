import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { createRequestHandler, createStaticHandler, createStaticRouter, StaticRouterProvider } from "react-router";

process.env.SHOPIFY_API_KEY = "app-ssr-test";
process.env.SHOPIFY_API_SECRET = "app-ssr-test-secret";
process.env.SHOPIFY_APP_URL = "https://app.example.test";
process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/unused";
globalThis.prismaGlobal = { session: { count: async () => 0 } };

const serverRoot = resolve("build/server");
const bundle = existsSync(join(serverRoot, "index.js")) ? join(serverRoot, "index.js") :
  join(serverRoot, readdirSync(serverRoot).find((name) => name.startsWith("nodejs_")), "index.js");
const build = await import(pathToFileURL(bundle));
const App = build.routes["routes/app"].module.default;
const Index = build.routes["routes/app._index"].module.default;

const fresh = {
  layout: "carousel_slider", template: "index", themeId: "current", previewPath: "/",
  updatedAt: new Date().toISOString(), chosenAt: null, contentConfirmedAt: null, savedAt: null,
  completedAt: null, dismissedAt: null, editorOpenedAt: null, previewOpenedAt: null, firstStorefrontAt: null,
};

for (const [state, progress] of [
  ["new store", fresh],
  ["returning store", { ...fresh, chosenAt: new Date(), editorOpenedAt: new Date() }],
  ["completed setup", { ...fresh, chosenAt: new Date(), contentConfirmedAt: new Date(), savedAt: new Date(), completedAt: new Date() }],
  ["store with unavailable onboarding storage", null],
]) {
  test(`the production app homepage server-renders for a ${state}`, async () => {
    const routes = [{
      path: "/app", Component: App, loader: () => ({ apiKey: "app-ssr-test" }),
      children: [{ index: true, Component: Index, loader: () => ({
        apiKey: "app-ssr-test", shop: "test.myshopify.com", isPro: true, onboarding: progress,
        billing: { isDevStore: true }, billingConfig: { trialDays: 7 },
      }) }],
    }];
    const handler = createStaticHandler(routes);
    const context = await handler.query(new Request("https://app.example.test/app"));
    assert.equal(context.errors, null);
    const router = createStaticRouter(handler.dataRoutes, context);
    const html = renderToString(createElement(StaticRouterProvider, { router, context }));
    assert.match(html, /Section library/);
    if (progress) assert.match(html, /setup-guide-title/);
    else {
      assert.match(html, /Setup progress is temporarily unavailable/);
      assert.match(html, /Add to theme/);
      assert.match(html, /View setup instructions/);
    }
  });
}

test("the production request handler returns HTTP 200 for the library during an onboarding outage", async () => {
  const routes = { ...build.routes };
  for (const [id, data] of [
    ["routes/app", { apiKey: "app-ssr-test" }],
    ["routes/app._index", { apiKey: "app-ssr-test", shop: "test.myshopify.com", isPro: true,
      onboarding: null, billing: { isDevStore: true }, billingConfig: { trialDays: 7 } }],
  ]) {
    routes[id] = { ...routes[id], module: { ...routes[id].module, loader: async () => data } };
  }
  const handle = createRequestHandler({ ...build, routes }, "production");
  const response = await handle(new Request("https://app.example.test/app"));
  const html = await response.text();
  assert.equal(response.status, 200, html.slice(0, 500));
  assert.match(html, /Setup progress is temporarily unavailable/);
  assert.match(html, /Add to theme/);
});
