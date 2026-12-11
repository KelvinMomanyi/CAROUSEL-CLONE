import { writeFile } from "node:fs/promises";
import { components } from "../../../app/utils/component-library.js";
import { puppeteer } from "file:///C:/Users/voke/AppData/Local/npm-cache/_npx/15c61037b1978c83/node_modules/chrome-devtools-mcp/out/Default/gen/src/third_party/browser.js";

const base = "https://carousel-slider.onrender.com";
const results = [];
const browser = await puppeteer.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true,
  args: ["--disable-renderer-backgrounding", "--disable-background-timer-throttling"], protocolTimeout: 30000,
});

async function audit(width) {
  const page = await browser.newPage();
  await page.setViewport({ width, height: width < 500 ? 844 : 1000, isMobile: width < 500, hasTouch: width < 500 });
  let failedAssets = [], errors = [];
  page.on("pageerror", error => errors.push(error.message.slice(0, 200)));
  page.on("response", response => {
    const url = new URL(response.url());
    if (response.status() >= 400 && /preview-assets|extension-assets|demo-products/.test(url.pathname)) {
      failedAssets.push({ path: url.pathname, status: response.status() });
    }
  });
  try {
    for (const { handle } of components) {
      const job = { handle, width };
      errors = [];
      failedAssets = [];
      try {
        const response = await page.goto(base + "/preview/" + job.handle, { waitUntil: "domcontentloaded", timeout: 22000 });
        await page.waitForNetworkIdle({ idleTime: 300, timeout: 3500 }).catch(() => {});
        const dimensions = await page.evaluate(() => {
          const root = document.querySelector("[data-carousel-root], main > *, .merch, body > section");
          const imageErrors = [...document.images].filter(img => img.complete && img.naturalWidth === 0 && !!img.currentSrc).length;
          const box = root?.getBoundingClientRect();
          return {
            hasContent: (root || document.body).scrollHeight > 45,
            viewport: innerWidth, width: document.documentElement.scrollWidth,
            imageErrors,
            root: box && { width: Math.round(box.width), height: Math.round(box.height) },
            invalidCopy: /liquid error|translation missing:|missing translation:/i.test(document.body.innerText),
          };
        });
        const status = response.status();
        const pass = status === 200 && dimensions.hasContent && dimensions.width <= dimensions.viewport + 2 &&
          !dimensions.invalidCopy && !dimensions.imageErrors && !errors.length && !failedAssets.length;
        results.push({ ...job, pass, status, ...dimensions, failedAssets, errors });
        console.log(JSON.stringify({ ...job, status, pass, overflow: dimensions.width > dimensions.viewport + 2, imageErrors: dimensions.imageErrors }));
      } catch (error) {
        results.push({ ...job, pass: false, error: error.message.slice(0, 240), failedAssets, errors });
        console.log(JSON.stringify(results.at(-1)));
      }
    }
  } finally {
    await page.close();
  }
}

try {
  await Promise.all([audit(1440), audit(390)]);
} finally {
  await browser.close();
  results.sort((a, b) => a.handle.localeCompare(b.handle) || a.width - b.width);
  await writeFile(new URL("render-preview-results.json", import.meta.url), JSON.stringify(results, null, 2) + "\n");
}
