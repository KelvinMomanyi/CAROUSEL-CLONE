import { writeFile } from 'node:fs/promises';
import { puppeteer } from 'file:///C:/Users/voke/AppData/Local/npm-cache/_npx/15c61037b1978c83/node_modules/chrome-devtools-mcp/out/Default/gen/src/third_party/browser.js';

const origin = 'https://newsliderapp.myshopify.com';
const templates = {
  home: '/',
  product: '/products/amazing-aluminum-bag-collection1',
  collection: '/collections/automated-collection',
  page: '/pages/data-sharing-opt-out',
};
const themes = [
  { name: 'Dawn', id: 177238245679, pages: ['home'], selector: '[data-shv-main-slider]' },
  { name: 'Tinker', id: 183757930799, pages: ['home'], selector: '[data-shv-main-slider]' },
  { name: 'test-data', id: 177238278447, pages: Object.keys(templates) },
  { name: 'fragrance', id: 180996407599, pages: Object.keys(templates) },
  { name: 'fragranceTheme/master', id: 181007581487, pages: Object.keys(templates) },
];

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const results = [];

async function check(theme) {
  const context = await browser.createBrowserContext();
  try {
    const page = await context.newPage();
    await page.setRequestInterception(true);
    page.on('request', request => {
      if (request.method() === 'POST' && new URL(request.url()).pathname === '/apps/carousel/analytics') {
        return request.respond({ status: 204 });
      }
      return request.continue();
    });
    await page.goto(origin + '/password', { waitUntil: 'domcontentloaded', timeout: 40000 });
    const passwordField = await page.$('input[name="password"]');
    if (passwordField) {
      await passwordField.type(process.env.CAROUSEL_STOREFRONT_PASSWORD);
      await Promise.all([
        page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 40000 }),
        page.$eval('form[action*="password"]', form => form.requestSubmit()),
      ]);
    }
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    for (const template of theme.pages) {
      for (const width of [1440, 390]) {
        const errors = [];
        const failedCarouselAssets = new Set();
        const onError = error => errors.push(error.message);
        const onResponse = response => {
          if (response.status() >= 400 && response.url().includes('/carousel-storefront-')) {
            failedCarouselAssets.add(new URL(response.url()).pathname.split('/').at(-1));
          }
        };
        page.on('pageerror', onError);
        page.on('response', onResponse);
        try {
          await page.setViewport({ width, height: width < 500 ? 844 : 1000 });
          const url = new URL(templates[template], origin);
          url.searchParams.set('preview_theme_id', String(theme.id));
          const selector = theme.selector || '[data-shv-main-slider][data-carousel-block-id$="carousel_compat_primary"]';
          let response;
          for (let attempt = 0; attempt < 2; attempt++) {
            response = await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 45000 });
            if (response.status() < 500) break;
          }
          await page.waitForFunction(s => document.querySelector(s)?.dataset.shvMainInitialized === 'true', { timeout: 6000 }, selector).catch(() => {});
          const storefront = await page.evaluate(s => {
            const root = document.querySelector(s);
            const result = { renderedThemeId: window.Shopify?.theme?.id, pageWidth: document.documentElement.scrollWidth, path: location.pathname, mounted: Boolean(root) };
            if (!root) return result;
            const prev = root.querySelector('.shv-nav-prev');
            const next = root.querySelector('.shv-nav-next');
            const active = () => root.querySelector('.shv-slider-track > [data-carousel-slide]:first-child');
            const before = active();
            next?.click();
            const moved = active() !== before;
            prev?.click();
            const returned = active() === before;
            next?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
            const keyboard = active() !== before;
            prev?.click();
            const image = active()?.querySelector('.slider-img');
            const action = active()?.querySelector('.shv-add-to-cart-btn');
            const bounds = root.getBoundingClientRect();
            return {
              ...result, initialized: root.dataset.shvMainInitialized === 'true',
              width: Math.round(bounds.width), height: Math.round(bounds.height), fits: bounds.left >= -1 && bounds.right <= innerWidth + 1,
              slides: root.querySelectorAll('[data-carousel-slide]').length, moved, returned, keyboard,
              image: image?.tagName === 'IMG' ? (image.complete && image.naturalWidth > 0 ? 'loaded' : 'pending') : 'placeholder',
              actionName: action?.getAttribute('aria-label') || action?.innerText?.trim(),
              productLink: action?.getAttribute('href') || active()?.querySelector('.shv-slide-meta a')?.getAttribute('href'),
              hasTranslationError: /missing translation:|liquid error/i.test(root.textContent),
            };
          }, selector);
          const record = { theme: theme.name, template, viewport: width, http: response.status(), ...storefront, errors, failedCarouselAssets: [...failedCarouselAssets] };
          results.push(record);
          console.log(JSON.stringify(record));
        } catch (error) {
          const record = { theme: theme.name, template, viewport: width, error: error.message };
          results.push(record);
          console.log(JSON.stringify(record));
        } finally {
          page.off('pageerror', onError);
          page.off('response', onResponse);
        }
      }
    }
  } finally {
    await context.close();
  }
}

try {
  for (const result of await Promise.allSettled(themes.map(check))) {
    if (result.status === 'rejected') console.log(result.reason.message);
  }
} finally {
  await browser.close();
  await writeFile(new URL('./theme-compatibility-results.json', import.meta.url), JSON.stringify(results, null, 2));
}
