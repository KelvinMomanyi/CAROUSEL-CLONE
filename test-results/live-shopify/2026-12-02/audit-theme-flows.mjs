import { writeFile } from 'node:fs/promises';
import { puppeteer } from 'file:///C:/Users/voke/AppData/Local/npm-cache/_npx/15c61037b1978c83/node_modules/chrome-devtools-mcp/out/Default/gen/src/third_party/browser.js';
import { readAuditPassword, openAuthenticatedPage } from './audit-browser.mjs';

const password = await readAuditPassword();
const origin = 'https://newsliderapp.myshopify.com';
const directory = new URL('./', import.meta.url);
const themes = [
  { name: 'Dawn', id: '177238245679' },
  { name: 'Tinker 3.3.1', id: '183757930799' },
  { name: 'Velour development preview', id: '190545461551' },
].filter(theme => process.argv.includes('--velour-recheck') ? theme.id === '190545461551' : (!process.env.CAROUSEL_FLOW_THEMES || process.env.CAROUSEL_FLOW_THEMES.split(',').includes(theme.id)));
const results = [];
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'], protocolTimeout: 45000 });
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const save = async record => {
  results.push(record);
  console.log(JSON.stringify(record));
  await writeFile(new URL(process.argv.includes('--velour-recheck') ? 'theme-flow-recheck-results.json' : 'theme-flow-results.json', directory), JSON.stringify({ at: new Date().toISOString(), results }, null, 2));
};

async function nativeStyles(page) {
  return page.evaluate(() => {
    const root = '[data-carousel-root]';
    const nodes = [...document.querySelectorAll('header,footer,[role="navigation"],header a,header button,header summary')]
      .filter(node => !node.closest(root) && node.getBoundingClientRect().width > 0).slice(0, 45);
    const props = ['display','position','color','backgroundColor','fontFamily','fontSize','fontWeight','lineHeight','borderRadius','paddingTop','paddingRight','paddingBottom','paddingLeft'];
    return nodes.map((node, index) => {
      const computed = getComputedStyle(node);
      const rect = node.getBoundingClientRect();
      return { index, tag: node.tagName, id: node.id, class: String(node.className).slice(0, 100), width: Math.round(rect.width), height: Math.round(rect.height),
        style: Object.fromEntries(props.map(prop => [prop, computed[prop]])) };
    });
  });
}

async function cssIsolation(page) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await delay(450);
  const before = await nativeStyles(page);
  const disabled = await page.evaluate(() => {
    const links = [...document.querySelectorAll('link[rel="stylesheet"][href]')].filter(link => link.href.includes('/extensions/') && /slide-extension|carousel/.test(link.href));
    links.forEach(link => { link.disabled = true; link.dataset.auditCssDisabled = 'true'; });
    return links.length;
  });
  await delay(400);
  const withoutAppCss = await nativeStyles(page);
  await page.evaluate(() => document.querySelectorAll('link[data-audit-css-disabled]').forEach(link => { link.disabled = false; delete link.dataset.auditCssDisabled; }));
  await delay(400);
  const restored = await nativeStyles(page);
  const differences = before.flatMap((node, index) => {
    const other = withoutAppCss[index];
    if (!other || node.tag !== other.tag || node.id !== other.id) return [{ index, reason: 'native node list changed' }];
    const fields = ['width','height',...Object.keys(node.style)];
    const changed = fields.filter(key => (node.style[key] ?? node[key]) !== (other.style[key] ?? other[key]));
    return changed.length ? [{ index, tag: node.tag, id: node.id, class: node.class, changed, withApp: node, withoutApp: other }] : [];
  });
  return { disabledAppStylesheets: disabled, nativeElementsCompared: before.length, differences,
    restored: JSON.stringify(before) === JSON.stringify(restored), method: 'browser-only stylesheet toggle; no theme files changed' };
}

async function nativeControl(page, kind) {
  const candidate = await page.evaluate(kind => {
    const pool = [...document.querySelectorAll('header button,header summary,header a,header-drawer button,header-drawer summary,[data-header-drawer] button')];
    const matches = pool.filter(node => {
      const rect = node.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0 || getComputedStyle(node).visibility === 'hidden') return false;
      const description = [node.getAttribute('aria-label'),node.getAttribute('aria-controls'),node.id,String(node.className),node.getAttribute('title')].join(' ');
      return kind === 'menu' ? /menu|hamburger/i.test(description) : /search/i.test(description);
    });
    const node = matches[0];
    if (!node) return { found: false };
    node.setAttribute('data-audit-control', kind);
    node.scrollIntoView({ block: 'center', behavior: 'instant' });
    return { found: true, tag: node.tagName, label: node.getAttribute('aria-label'), controls: node.getAttribute('aria-controls') };
  }, kind);
  if (!candidate.found) return candidate;
  await page.click('[data-audit-control="' + kind + '"]');
  await delay(650);
  const opened = await page.evaluate(kind => {
    const node = document.querySelector('[data-audit-control="' + kind + '"]');
    const target = node?.getAttribute('aria-controls') && document.getElementById(node.getAttribute('aria-controls'));
    const dialog = document.querySelector('dialog[open]');
    const details = node?.closest('details');
    const inputs = [...document.querySelectorAll('input[type="search"],input[name="q"]')].filter(input => input.getBoundingClientRect().width > 0);
    return { expanded: node?.getAttribute('aria-expanded'), detailsOpen: Boolean(details?.open), dialogOpen: Boolean(dialog),
      targetVisible: Boolean(target && target.getBoundingClientRect().height > 0 && getComputedStyle(target).visibility !== 'hidden'), visibleSearchInputs: inputs.length };
  }, kind);
  await page.keyboard.press('Escape');
  await delay(450);
  await page.evaluate(kind => document.querySelector('[data-audit-control="' + kind + '"]')?.removeAttribute('data-audit-control'), kind);
  return { ...candidate, ...opened };
}

async function mainSlider(page, width) {
  const selector = '[data-shv-main-slider]';
  if (!await page.$(selector)) return { present: false };
  await page.$eval(selector, root => root.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const state = () => page.$eval(selector, root => root.querySelector('.shv-slider-track')?.firstElementChild?.dataset.carouselIndex);
  const before = await state();
  await page.click(selector + ' .shv-nav-next');
  await delay(650);
  const next = await state();
  await page.focus(selector + ' .shv-nav-next');
  await page.keyboard.press('ArrowRight');
  await delay(650);
  const keyboard = await state();
  const result = { present: true, before, next, keyboard, nextWorks: before !== next, keyboardWorks: next !== keyboard };
  if (width < 500) {
    const bounds = await page.$eval(selector, root => {
      root.scrollIntoView({ block: 'center', behavior: 'instant' });
      const rect = root.getBoundingClientRect();
      return { y: Math.min(innerHeight - 120, Math.max(150, rect.top + 220)) };
    });
    const touch = await page.createCDPSession();
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: width - 45, y: bounds.y }] });
    for (const x of [width - 95, width - 155, width - 215, 45]) {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: bounds.y }] });
      await delay(45);
    }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await touch.detach();
    await delay(700);
    result.afterSwipe = await state();
    result.swipeWorks = result.afterSwipe !== keyboard;
  }
  result.instanceIsolation = await page.evaluate(() => {
    const roots = [...document.querySelectorAll('[data-shv-main-slider]')];
    if (roots.length < 2) return { instances: roots.length, applicable: false };
    const first = root => root.querySelector('.shv-slider-track')?.firstElementChild;
    const initial = roots.map(first);
    roots[0].querySelector('.shv-nav-next')?.click();
    return { instances: roots.length, applicable: true, targetMoved: first(roots[0]) !== initial[0], othersUnchanged: roots.slice(1).every((root, index) => first(root) === initial[index + 1]) };
  });
  result.reconnect = await page.evaluate(() => {
    const root = document.querySelector('[data-shv-main-slider]');
    const section = root.closest('[id^="shopify-section-"]');
    const target = section || root;
    const detail = { sectionId: section?.id.replace('shopify-section-', '') };
    const parent = root.parentNode;
    const nextSibling = root.nextSibling;
    target.dispatchEvent(new CustomEvent('shopify:section:unload', { bubbles: true, detail }));
    root.remove();
    parent.insertBefore(root, nextSibling);
    target.dispatchEvent(new CustomEvent('shopify:section:load', { bubbles: true, detail }));
    const before = root.querySelector('.shv-slider-track').firstElementChild;
    root.querySelector('.shv-nav-next').click();
    return { initialized: root.dataset.shvMainInitialized === 'true', navigationWorks: root.querySelector('.shv-slider-track').firstElementChild !== before };
  });
  return result;
}

async function reconnectComponents(page) {
  return page.evaluate(() => {
    const results = [];
    for (const selector of ['motion-helix-spiral','motion-testimonials','carousel-product-slideshow']) {
      const node = document.querySelector(selector);
      if (!node) continue;
      const parent = node.parentNode;
      const sibling = node.nextSibling;
      const controller = node.controller;
      node.remove(); parent.insertBefore(node, sibling);
      const before = selector === 'motion-helix-spiral' ? node.rotation : node.activeIndex ?? node.dataset.activeIndex;
      if (selector === 'motion-helix-spiral') node.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      else if (selector === 'motion-testimonials') node.querySelector('[data-testimonial-dot]:nth-child(2)')?.click();
      else node.querySelector('[data-next]')?.click();
      const after = selector === 'motion-helix-spiral' ? node.rotation : node.activeIndex ?? node.dataset.activeIndex;
      results.push({ selector, before, after, controlWorks: before !== after, oldControllerAborted: controller?.signal.aborted, newControllerActive: node.controller ? !node.controller.signal.aborted : undefined });
    }
    return results;
  });
}

async function quickAdd(page) {
  const before = await page.evaluate(async () => {
    const cart = await (await fetch('/cart.js')).json();
    return { count: cart.item_count, items: cart.items.map(item => ({ key: item.key, quantity: item.quantity })) };
  });
  if (before.count !== 0) throw new Error('Isolated test cart was unexpectedly nonempty.');
  const selector = 'carousel-product-slideshow';
  if (!await page.$(selector)) return { present: false };
  try {
    const chosen = await page.$eval(selector, root => {
      root.querySelector('[data-next]')?.click();
      const form = root.querySelector('.is-active form[data-product-form]') || root.querySelector('form[data-product-form]');
      const button = form?.querySelector('[data-add-button]');
      const value = form?.querySelector('[data-variant-id]');
      if (!button || button.disabled || !value) return { available: false };
      button.setAttribute('data-audit-add', 'true');
      button.scrollIntoView({ block: 'center', behavior: 'instant' });
      return { available: true, variant: value.value };
    });
    if (!chosen.available) return { present: true, ...chosen };
    const responsePromise = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/cart/add.js'), { timeout: 20000 });
    await page.click('[data-audit-add]');
    const response = await responsePromise;
    await delay(1900);
    const after = await page.evaluate(async () => {
      const cart = await (await fetch('/cart.js')).json();
      return { count: cart.item_count, variants: cart.items.map(item => String(item.variant_id)),
        cartBadge: document.querySelector('#cart-icon-bubble,cart-icon')?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 180),
        openDialogs: [...document.querySelectorAll('dialog[open],cart-drawer.active,cart-notification.active')].map(node => node.tagName), path: location.pathname };
    });
    return { present: true, status: response.status(), selectedVariant: chosen.variant, before: before.count, after,
      correctVariant: after.variants.includes(chosen.variant), addedOne: after.count === before.count + 1 };
  } finally {
    await page.evaluate(async () => { await fetch('/cart/clear.js', { method: 'POST', headers: { Accept: 'application/json' } }); });
    const cleanup = await page.evaluate(async () => (await (await fetch('/cart.js')).json()).item_count);
    if (cleanup !== 0) throw new Error('Test cart cleanup did not return to zero.');
  }
}

try {
  for (const theme of themes) {
    const { context, page } = await openAuthenticatedPage(browser, password);
    const errors = [];
    page.on('pageerror', error => errors.push((error.stack || error.message).slice(0, 900)));
    try {
      for (const width of [1440, 390]) {
        const errorOffset = errors.length;
        await page.bringToFront();
        await page.setViewport({ width, height: width < 500 ? 844 : 1000, hasTouch: width < 500 });
        await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
        const response = await page.goto(origin + '/?preview_theme_id=' + theme.id, { waitUntil: 'networkidle2', timeout: 45000 });
        await page.waitForFunction(() => document.querySelector('[data-shv-main-slider]')?.dataset.shvMainInitialized === 'true', { timeout: 10000 });
        const record = { kind: 'theme-flows', theme: theme.name, id: theme.id, width, status: response.status(),
          cssIsolation: await cssIsolation(page), menu: await nativeControl(page, 'menu'), search: await nativeControl(page, 'search') };
        // Each input check starts with a fresh page so a theme's open search or
        // menu panel cannot obscure a carousel and invalidate pointer results.
        await page.goto(origin + '/?preview_theme_id=' + theme.id, { waitUntil: 'networkidle2', timeout: 45000 });
        await page.waitForFunction(() => document.querySelector('[data-shv-main-slider]')?.dataset.shvMainInitialized === 'true', { timeout: 10000 });
        record.main = await mainSlider(page, width);
        record.reconnect = await reconnectComponents(page);
        record.layout = await page.evaluate(() => ({ viewport: innerWidth, pageWidth: document.documentElement.scrollWidth, overflow: document.documentElement.scrollWidth > innerWidth + 2 }));
        record.errors = errors.slice(errorOffset);
        await save(record);
        await page.screenshot({ path: new URL('flows-' + theme.id + '-' + width + '.png', directory).pathname.replace(/^\/([A-Za-z]:)/, '$1'), fullPage: false });
      }
      if (process.env.CAROUSEL_FLOW_SKIP_CART || process.argv.includes('--velour-recheck')) continue;
      await page.bringToFront();
      await page.setViewport({ width: 390, height: 844, hasTouch: true });
      await page.goto(origin + '/?preview_theme_id=' + theme.id, { waitUntil: 'networkidle2', timeout: 45000 });
      const cart = await quickAdd(page);
      const cartAfterCleanup = await page.evaluate(async () => (await (await fetch('/cart.js')).json()).item_count);
      const proxy = await page.evaluate(async () => {
        const response = await fetch('/apps/carousel/billing-status', { signal: AbortSignal.timeout(20000) });
        const type = response.headers.get('content-type');
        const value = type?.includes('json') ? await response.json() : null;
        return { status: response.status, contentType: type, active: value?.active, plan: value?.plan };
      }).catch(error => ({ error: error.message }));
      await save({ kind: 'cart-and-proxy', theme: theme.name, id: theme.id, cart, cartAfterCleanup, proxy, errors });
    } catch (error) {
      await save({ kind: 'theme-flow-error', theme: theme.name, id: theme.id, error: error.message, errors });
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
