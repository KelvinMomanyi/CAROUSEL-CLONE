import { writeFile } from 'node:fs/promises';
import { puppeteer } from 'file:///C:/Users/voke/AppData/Local/npm-cache/_npx/15c61037b1978c83/node_modules/chrome-devtools-mcp/out/Default/gen/src/third_party/browser.js';
import { readAuditPassword, openAuthenticatedPage } from './audit-browser.mjs';

const password = await readAuditPassword();
const directory = new URL('./', import.meta.url);
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const results = [];
try {
  const { context, page } = await openAuthenticatedPage(browser, password);
  try {
    const catalog = await page.evaluate(async () => {
      const response = await fetch('/products.json?limit=3');
      const value = await response.json();
      return { status: response.status, products: value.products.map(product => ({ handle: product.handle, title: product.title, image: product.images?.[0]?.src })) };
    });
    await writeFile(new URL('fixture-resources.json', directory), JSON.stringify(catalog, null, 2));
    console.log(JSON.stringify({ kind: 'public-fixture-resources', ...catalog }));
    if (process.argv.includes('--autoplay-only')) {
      await page.bringToFront();
      await page.setViewport({ width: 390, height: 844, hasTouch: true });
      await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
      await page.goto('https://newsliderapp.myshopify.com/?preview_theme_id=190543462703', { waitUntil: 'networkidle2', timeout: 45000 });
      const selector = '[id$="__carousel_safety_apps_20261202"] carousel-product-slideshow';
      await page.waitForFunction(selector => document.querySelector(selector)?.ready === true, { timeout: 8000 }, selector);
      console.log(JSON.stringify({ kind: 'live-autoplay-configuration', ...await page.$eval(selector, node => ({ dataset: { autoplay: node.dataset.autoplay, autoplayScript: node.dataset.autoplayScript }, scheduleLoaded: typeof node.queueAutoplay === 'function', slides: node.querySelectorAll('[data-slide]').length })) }));
      await page.$eval(selector, node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await page.mouse.move(1, 1);
      const state = () => page.$eval(selector, node => ({ index: node.dataset.activeIndex, seconds: node.dataset.autoplay, focused: node.contains(document.activeElement), hidden: document.hidden }));
      await new Promise(resolve => setTimeout(resolve, 350));
      const before = await state();
      await new Promise(resolve => setTimeout(resolve, 2450));
      const advanced = await state();
      await page.focus(selector + ' [data-next]');
      const focusBefore = await state();
      await new Promise(resolve => setTimeout(resolve, 2450));
      const focusAfter = await state();
      await page.$eval(selector, node => { if (node.contains(document.activeElement)) document.activeElement.blur(); });
      await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
      const reducedBefore = await state();
      await new Promise(resolve => setTimeout(resolve, 2450));
      const reducedAfter = await state();
      const autoplay = { before, advanced, focusBefore, focusAfter, reducedBefore, reducedAfter,
        advances: before.index !== advanced.index, pausesForKeyboardFocus: focusAfter.focused && focusBefore.index === focusAfter.index,
        pausesForReducedMotion: reducedBefore.index === reducedAfter.index };
      console.log(JSON.stringify({ kind: 'live-horizon-autoplay', ...autoplay }));
      await writeFile(new URL('horizon-autoplay-results.json', directory), JSON.stringify(autoplay, null, 2));
    } else if (!process.argv.includes('--resources-only')) {
      for (const width of [1440, 390]) {
        const errors = [];
        const listener = error => errors.push((error.stack || error.message).slice(0, 900));
        page.on('pageerror', listener);
        await page.setViewport({ width, height: width < 500 ? 844 : 1000, hasTouch: width < 500 });
        await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
        const response = await page.goto('https://newsliderapp.myshopify.com/?preview_theme_id=190543462703', { waitUntil: 'networkidle2', timeout: 45000 });
        const record = { width, status: response.status(), ...await page.evaluate(() => ({
          themeId: window.Shopify?.theme?.id, viewport: innerWidth, pageWidth: document.documentElement.scrollWidth,
          sections: ['carousel_safety_apps_20261202','carousel_safety_flex_20261202'].map(suffix => {
            const section = document.querySelector('[id$="__' + suffix + '"]');
            return { name: suffix, present: Boolean(section), blocks: [...(section?.querySelectorAll('[data-carousel-root]') || [])].map(root => {
              const rect = root.getBoundingClientRect();
              return { layout: root.dataset.carouselLayout, width: Math.round(rect.width), height: Math.round(rect.height),
                fits: rect.width > 0 && rect.height > 0 && rect.left >= -3 && rect.right <= innerWidth + 3,
                mainReady: root.matches('[data-shv-main-slider]') ? root.dataset.shvMainInitialized === 'true' : undefined,
                hotspots: root.dataset.carouselLayout === 'shoppable_gallery' ? root.querySelectorAll('.ms-hotspot').length : undefined,
                galleryImages: root.dataset.carouselLayout === 'shoppable_gallery' ? root.querySelectorAll('img').length : undefined,
                missingTranslation: /missing translation:|translation missing:|liquid error/i.test(root.textContent) };
            }) };
          }),
          placementStylesheet: [...document.querySelectorAll('link[href]')].find(link => link.href.includes('carousel-placement.css'))?.href,
        })), errors };
        results.push(record);
        console.log(JSON.stringify(record));
        for (const section of record.sections) {
          const selector = '[id$="__' + section.name + '"] [data-shv-main-slider]';
          if (await page.$(selector)) {
            await page.$eval(selector, root => root.scrollIntoView({ block: 'center', behavior: 'instant' }));
            const before = await page.$eval(selector, root => root.querySelector('.shv-slider-track').firstElementChild.dataset.carouselIndex);
            await page.click(selector + ' .shv-nav-next');
            const after = await page.$eval(selector, root => root.querySelector('.shv-slider-track').firstElementChild.dataset.carouselIndex);
            section.mainNavigationWorks = before !== after;
            await page.screenshot({ path: new URL('horizon-' + section.name + '-' + width + '.png', directory).pathname.replace(/^\/([A-Za-z]:)/, '$1'), fullPage: false });
          }
        }
        page.off('pageerror', listener);
        await writeFile(new URL('horizon-placement-results.json', directory), JSON.stringify({ at: new Date().toISOString(), results }, null, 2));
      }
    }
  } finally {
    await context.close();
  }
} finally {
  await browser.close();
}
