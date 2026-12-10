import { writeFile } from 'node:fs/promises';
import { puppeteer } from 'file:///C:/Users/voke/AppData/Local/npm-cache/_npx/15c61037b1978c83/node_modules/chrome-devtools-mcp/out/Default/gen/src/third_party/browser.js';

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const base = 'https://newsliderapp.myshopify.com';
const result = {};
const primary = '[data-shv-main-slider][data-carousel-block-id$="carousel_compat_primary"]';

try {
  const page = await browser.newPage();
  await page.setRequestInterception(true);
  page.on('request', request => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/apps/carousel/analytics') return request.respond({ status: 204 });
    return request.continue();
  });
  await page.goto(base + '/password', { waitUntil: 'domcontentloaded' });
  await page.type('input[name="password"]', process.env.CAROUSEL_STOREFRONT_PASSWORD);
  await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), page.$eval('form[action*="password"]', form => form.requestSubmit())]);
  await page.setViewport({ width: 320, height: 800, isMobile: true, hasTouch: true });
  await page.goto(base + '/?preview_theme_id=177238278447', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForFunction(selector => document.querySelector(selector)?.dataset.shvMainInitialized === 'true', { timeout: 15000 }, primary);

  const slideshow = 'carousel-product-slideshow[data-carousel-block-id$="carousel_compat_slideshow"]';
  await page.waitForFunction(selector => document.querySelector(selector)?.ready, { timeout: 12000 }, slideshow);
  await page.$eval(slideshow, element => element.scrollIntoView({ block: 'center' }));
  result.productSlideshow = await page.$eval(slideshow, async element => {
    const before = element.dataset.activeIndex;
    await new Promise(resolve => setTimeout(resolve, 4600));
    const after = element.dataset.activeIndex;
    element.querySelector('[data-next]').click();
    return { configuredSeconds: element.dataset.autoplay, before, after, manualNextWorks: element.dataset.activeIndex !== after };
  });

  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  const active = () => page.$eval(primary, element => element.querySelector('.shv-slider-track').firstElementChild.dataset.carouselIndex);
  await page.$eval(primary, element => element.scrollIntoView({ block: 'center' }));
  const beforeSwipe = await active();
  const startY = await page.$eval(primary, element => Math.max(140, Math.round(element.getBoundingClientRect().top + 220)));
  const session = await page.createCDPSession();
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 270, y: startY }] });
  for (let x = 240; x >= 55; x -= 30) await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: startY }] });
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await session.detach();
  const afterSwipe = await active();
  await page.$eval(primary + ' .shv-nav-next', element => element.scrollIntoView({ block: 'center' }));
  await page.tap(primary + ' .shv-nav-next');
  const afterTap = await active();
  result.touch = { beforeSwipe, afterSwipe, afterTap, swipeChangedSlide: beforeSwipe !== afterSwipe, nextTapChangedSlide: afterSwipe !== afterTap };
  result.emptyCollections = await page.evaluate(() => ({
    emptyRenderCount: document.querySelectorAll('[data-carousel-block-id$="carousel_compat_empty"]').length,
    noSelectionRenderCount: document.querySelectorAll('[data-carousel-block-id$="carousel_compat_no_selection"]').length,
  }));
  result.smallScreen = await page.$eval(primary, element => ({ viewport: innerWidth, width: Math.round(element.getBoundingClientRect().width), height: Math.round(element.getBoundingClientRect().height) }));
  const productLink = await page.$eval(primary, element => element.querySelector('.shv-slider-track .shv-slide:first-child a.shv-add-to-cart-btn').href);
  const productResponse = await page.goto(`${productLink}?preview_theme_id=177238278447`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  result.productHandoff = { status: productResponse.status(), path: new URL(page.url()).pathname };

  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const home = await page.goto(base + '/?preview_theme_id=180996407599', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForNetworkIdle({ timeout: 5000 }).catch(() => {});
  result.fragranceWithoutCarousel = { status: home.status(), ...await page.evaluate(() => ({ theme: Shopify.theme.name, carousel: Boolean(document.querySelector('[data-shv-main-slider]')), viewport: innerWidth, pageWidth: document.documentElement.scrollWidth })), errors: [...errors] };
  errors.length = 0;
  const collection = await page.goto(base + '/collections/automated-collection?preview_theme_id=180996407599', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForNetworkIdle({ timeout: 5000 }).catch(() => {});
  result.fragranceCollectionWithoutCarousel = { status: collection.status(), errors: [...errors] };

  const legacy = await page.goto(base + '/?preview_theme_id=177238311215', { waitUntil: 'domcontentloaded', timeout: 45000 });
  result.vintageBaseline = { status: legacy.status(), theme: await page.evaluate(() => window.Shopify?.theme?.name) };
} catch (error) {
  result.error = error.message;
  process.exitCode = 1;
} finally {
  console.log(JSON.stringify(result));
  await browser.close();
  await writeFile(new URL('./theme-compatibility-edge-cases.json', import.meta.url), JSON.stringify(result, null, 2));
}
