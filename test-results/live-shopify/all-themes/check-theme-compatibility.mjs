import { readFile, writeFile } from 'node:fs/promises';
import { puppeteer } from 'file:///C:/Users/voke/AppData/Local/npm-cache/_npx/15c61037b1978c83/node_modules/chrome-devtools-mcp/out/Default/gen/src/third_party/browser.js';

const origin = 'https://newsliderapp.myshopify.com';
const password = process.env.CAROUSEL_STOREFRONT_PASSWORD;
if (!password) throw new Error('Set CAROUSEL_STOREFRONT_PASSWORD.');
const backups = JSON.parse(await readFile(new URL('./original-home-templates.json', import.meta.url), 'utf8'));
const themes = process.env.CAROUSEL_VELOUR_THEME
  ? [{ name: 'velour', id: process.env.CAROUSEL_VELOUR_THEME, wrapper: 'Shopify default', developmentCopy: true }]
  : [...backups.map(({name, id, wrapper}) => ({name, id, wrapper})), { name: 'debut-vintage-theme', id: '177238311215', legacy: true }];
const selected = process.env.CAROUSEL_THEME_IDS?.split(',');
const queue = selected ? themes.filter(theme => selected.includes(theme.id)) : themes;
const suffix = process.env.CAROUSEL_REPORT_SUFFIX || (process.env.CAROUSEL_VELOUR_THEME ? 'velour' : 'drafts');
const mainSelector = '[data-shv-main-slider][data-carousel-block-id$="carousel_suite_main"]';
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--disable-background-networking'] });
const results = [];

function record(result) {
  results.push(result);
  console.log(JSON.stringify({name:result.name, id:result.id, width:result.width, status:result.status, renderedThemeId:result.renderedThemeId, main:result.main?.realInputWorks, slideshow:result.slideshow?.moves, coverflow:result.coverflow?.moves, error:result.error, pageErrors:result.errors?.length }));
}

async function openStore(context) {
  const page = await context.newPage();
  await page.setRequestInterception(true);
  page.on('request', request => {
    const url = new URL(request.url());
    if (request.method() === 'POST' && url.pathname === '/apps/carousel/analytics') return request.respond({status: 204});
    if (request.resourceType() === 'media') return request.abort();
    if (request.resourceType() === 'script' && url.origin !== origin && !url.hostname.endsWith('.shopify.com') && !url.hostname.endsWith('.shopifycdn.com') && !url.hostname.endsWith('.shopifysvc.com')) return request.abort();
    return request.continue();
  });
  await page.goto(origin + '/password', { waitUntil: 'domcontentloaded', timeout: 40000 });
  if (await page.$('input[name="password"]')) {
    await page.type('input[name="password"]', password);
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 40000 }),
      page.$eval('form[action*="password"]', form => form.requestSubmit()),
    ]);
  }
  await page.emulateMediaFeatures([{name: 'prefers-reduced-motion', value: 'reduce'}]);
  return page;
}

async function testTheme(page, theme, width) {
  const errors = [];
  const assetErrors = [];
  const onError = error => errors.push(error.message.slice(0, 240));
  const onResponse = response => {
    const url = new URL(response.url());
    if (response.status() >= 400 && url.pathname.includes('/extensions/') && /carousel/.test(url.pathname)) {
      assetErrors.push({ file: url.pathname.split('/').at(-1), status: response.status() });
    }
  };
  page.on('pageerror', onError);
  page.on('response', onResponse);
  try {
    await page.setViewport({ width, height: width < 500 ? 844 : 1000, hasTouch: true });
    let response;
    for (let attempt = 1; attempt <= 2; attempt++) {
      response = await page.goto(`${origin}/?preview_theme_id=${theme.id}`, { waitUntil: 'domcontentloaded', timeout: 18000 }).catch(() => null);
      if (!response) break;
      if (response.status() < 500) break;
    }
    if (!process.env.CAROUSEL_BASELINE_ONLY && !theme.legacy && (!response || response.ok())) {
      await page.waitForFunction(selector =>
        document.querySelector(selector)?.dataset.shvMainInitialized === 'true' &&
        document.querySelector('carousel-product-slideshow[data-carousel-block-id$="carousel_suite_slideshow"]')?.ready &&
        document.querySelector('[data-carousel-block-id$="carousel_suite_3d"] motion-helix-spiral')?.controller,
      { timeout: 5500 }, mainSelector).catch(() => {});
    }
    const storefront = await page.evaluate(selector => {
      const main = document.querySelector(selector);
      const pss = document.querySelector('carousel-product-slideshow[data-carousel-block-id$="carousel_suite_slideshow"]');
      const coverflow = document.querySelector('[data-carousel-block-id$="carousel_suite_3d"] motion-helix-spiral');
      const dimensions = element => {
        if (!element) return null;
        const bounds = element.getBoundingClientRect();
        return { width: Math.round(bounds.width), height: Math.round(bounds.height), fits: bounds.width > 0 && bounds.left >= -2 && bounds.right <= document.documentElement.clientWidth + 2 };
      };
      const active = () => main?.querySelector('.shv-slider-track').firstElementChild;
      const start = active();
      const next = main?.querySelector('.shv-nav-next');
      const previous = main?.querySelector('.shv-nav-prev');
      next?.click();
      const nextWorks = Boolean(start && active() !== start);
      previous?.click();
      const prevWorks = Boolean(start && active() === start);
      next?.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true}));
      const keyWorks = Boolean(start && active() !== start);
      previous?.click();
      const variantInput = () => pss?.querySelector('.is-active [data-variant-id]');
      const initialIndex = pss?.dataset.activeIndex;
      pss?.querySelector('[data-next]')?.click();
      const slideshowMoves = Boolean(pss?.ready && pss.dataset.activeIndex !== initialIndex);
      const activeCard = pss?.querySelector('.is-active');
      const initialVariant = variantInput()?.value;
      const radios = [...(activeCard?.querySelectorAll('input[data-option-input]') || [])];
      for (const radio of radios) {
        if (!radio.checked) radio.click();
        if (variantInput()?.value && variantInput().value !== initialVariant) break;
      }
      const rotation = coverflow?.rotation;
      coverflow?.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true}));
      const image = active()?.querySelector('.slider-img');
      return {
        renderedThemeId: window.Shopify?.theme?.id,
        version: window.Shopify?.theme?.schema_version,
        viewport: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
        main: main ? {
          ready: main.dataset.shvMainInitialized === 'true', ...dimensions(main), nextWorks, prevWorks, keyWorks,
          slides: main.querySelectorAll('[data-carousel-slide]').length,
          image: image?.tagName === 'IMG' ? image.complete && image.naturalWidth > 0 : image?.tagName?.toLowerCase() || null,
          cta: active()?.querySelector('.shv-add-to-cart-btn')?.getAttribute('aria-label'),
          brokenCopy: /missing translation:|liquid error/i.test(main.textContent),
        } : null,
        slideshow: pss ? {
          ready: Boolean(pss.ready), ...dimensions(pss), moves: slideshowMoves,
          products: pss.querySelectorAll('form[data-product-form]').length,
          optionCount: radios.length, variantChanged: Boolean(initialVariant && variantInput()?.value && variantInput().value !== initialVariant),
          brokenCopy: /missing translation:|liquid error/i.test(pss.textContent),
        } : null,
        coverflow: coverflow ? {
          ready: Boolean(coverflow.controller && !coverflow.controller.signal.aborted), ...dimensions(coverflow),
          cards: coverflow.querySelectorAll('[data-helix-card]').length, moves: Number.isFinite(rotation) && rotation !== coverflow.rotation,
        } : null,
      };
    }, mainSelector);
    if (!theme.legacy && storefront.main?.ready && storefront.main.fits) {
      const readActive = () => page.$eval(mainSelector, root => root.querySelector('.shv-slider-track').firstElementChild.dataset.carouselIndex);
      const before = await readActive();
      const target = mainSelector + ' .shv-nav-next';
      try {
        await page.$eval(target, button => button.scrollIntoView({ block: 'center', behavior: 'instant' }));
        await new Promise(resolve => setTimeout(resolve, 300));
        storefront.main.pointerTarget = await page.$eval(target, button => {
          const rect = button.getBoundingClientRect();
          const element = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
          return { hitsButton: button.contains(element), x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, tag: element?.tagName, className: String(element?.className || '').slice(0, 120) };
        });
        const { hitsButton, x, y } = storefront.main.pointerTarget;
        if (hitsButton) {
          if (width < 500) await page.touchscreen.tap(x,y); else await page.mouse.click(x,y);
          storefront.main.realInputWorks = before !== await readActive();
        }
      } catch (error) {
        storefront.main.realInputError = error.message;
      }
    }
    record({ ...theme, width, status: response?.status(), ...storefront, errors: [...new Set(errors)], assetErrors });
  } catch (error) {
    record({ ...theme, width, error: error.message });
  } finally {
    page.off('pageerror', onError);
    page.off('response', onResponse);
  }
}

const tasks = queue.flatMap(theme => [1440, 390].map(width => ({ theme, width })));
async function work() {
  const context = await browser.createBrowserContext();
  try {
    const page = await openStore(context);
    for (let task; (task = tasks.shift());) await testTheme(page, task.theme, task.width);
  } catch (error) {
    record({ error: error.message });
  } finally {
    await context.close().catch(() => {});
  }
}

try {
  await Promise.allSettled(Array.from({length: Math.min(2, tasks.length)}, work));
} finally {
  await browser.close().catch(() => {});
  await writeFile(new URL(`./${suffix}-compatibility.json`, import.meta.url), JSON.stringify(results, null, 2));
}
