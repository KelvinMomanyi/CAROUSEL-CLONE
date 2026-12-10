import { readFile, writeFile } from 'node:fs/promises';
import { puppeteer } from 'file:///C:/Users/voke/AppData/Local/npm-cache/_npx/15c61037b1978c83/node_modules/chrome-devtools-mcp/out/Default/gen/src/third_party/browser.js';

import { readAuditPassword } from './audit-browser.mjs';

const origin = 'https://newsliderapp.myshopify.com';
const password = await readAuditPassword();
const profiles = {
  slider: { label: 'Carousel Slider', asset: 'slider-main.js', ready: 'shvMainInitialized', click: '.shv-nav-next', items: '.shv-slider-track .shv-slide', state: 'first' },
  'product-slideshow': { label: 'Product Slideshow', asset: 'product-slideshow.js', click: '[data-next]', items: 'form[data-product-form]', state: 'slideshow' },
  product_coverflow: { label: 'Product Helix Spiral', asset: 'motion-helix.js', key: 'motion-helix-spiral', items: '[data-helix-card]', state: 'helix' },
  slide2: { label: 'Aerphone', asset: 'slider-03-aerphone.js', ready: 'slider03Ready', click: '[data-slider-03-next]', items: '.carousel .list .item', state: 'first' },
  slide4: { label: 'Swift', asset: 'slider-06.js', ready: 'slider06Ready', click: '[data-slider-06-next]', items: '.list .item', state: 'active' },
  slide5: { label: 'Orbit Ring', asset: 'slider-07.js', ready: 'slider07Ready', click: '.slider .item', items: '.slider .item', state: 'orbit' },
  slide7: { label: 'Elegance', asset: 'slider-09.js', ready: 'slider09Ready', click: '.carousel button.arrows-next, .arrows-next', items: '.carousel .list .item', state: 'active' },
  slide8: { label: 'Vanish', asset: 'slider-10.js', ready: 'slider10Ready', click: 'button[id^="next-"]', items: '[id^="slide-"] .item', state: 'first' },
  slide9: { label: 'Coverflow', asset: 'slider-11-cards.js', ready: 'slider11Ready', click: '[data-slider-11-next]', items: '[data-slider-11-track] .item', state: 'first', background: true },
  slide11: { label: 'Card Stack', asset: 'slider-13.js', ready: 'slider13Ready', click: '.slider-13-next', items: '.slider .item', state: 'stack' },
  slide12: { label: 'Modern', asset: 'slider-12.js', ready: 'slider12Ready', click: '.shv-nav-next', items: '.shv-slider-track .shv-slide', state: 'first' },
  product_story: { label: 'Horizontal Product Story', asset: 'motion-depth-story.js', key: 'motion-depth-story', items: '[data-depth-card]', state: 'story' },
  infinite_marquee: { label: 'Infinite Product Marquee', asset: 'motion-sections.css', items: '.ms-marquee__set:first-child a[href*="/products/"]', state: 'marquee' },
  animated_hero: { label: 'Split Reveal Hero', asset: 'motion-sections.css', items: '.ms-hero__actions a[href*="/products/"]', click: '.ms-hero__actions a[href*="/products/"]', state: 'link', minimum: 1 },
  shoppable_gallery: { label: 'Shoppable Gallery', asset: 'motion-sections.css', items: '.ms-hotspot[href*="/products/"]', click: '.ms-hotspot[href*="/products/"]', state: 'link' },
  image_reveal: { label: 'Hover Accordion', asset: 'motion-hover-accordion.js', click: '[data-accordion-panel]:nth-child(2) button, [data-accordion-panel]:nth-child(2)', items: '[data-accordion-panel]', state: 'accordion' },
  testimonials: { label: 'Testimonial Spotlight', asset: 'motion-sections.js', click: '[data-testimonial-dot]:nth-child(2)', items: '[data-testimonial-slide]', state: 'testimonials', image: false },
};
for (const variant of ['gallery_id_strings', 'gallery_path']) {
  if (process.env.CAROUSEL_GALLERY_DIAGNOSTICS) profiles[variant] = profiles.shoppable_gallery;
}
const original = JSON.parse(await readFile(new URL('./theme-baselines.json', import.meta.url), 'utf8'));
const dev = original.find(theme => theme.role === 'DEVELOPMENT');
const selectedThemes = process.env.CAROUSEL_THEME_IDS?.split(',') || ['177238245679', '183757930799', '184701124911'];
const selectedBlocks = process.env.CAROUSEL_BLOCKS?.split(',') || Object.keys(profiles);
const jobs = original.filter(theme => theme.role !== 'DEVELOPMENT').map(theme => ({
  id: theme.id.split('/').at(-1),
  previewId: (theme.role === 'MAIN' ? dev.id : theme.id).split('/').at(-1),
  name: theme.name,
  legacy: theme.files.some(file => file.filename === 'templates/index.liquid'),
})).filter(theme => !selectedThemes || selectedThemes.includes(theme.id.split('/').at(-1)));
const reduced = [{ name: 'prefers-reduced-motion', value: 'reduce' }];
const noPreference = [{ name: 'prefers-reduced-motion', value: 'no-preference' }];
const widths = (process.env.CAROUSEL_WIDTHS || '1440,390').split(',').map(Number);
const previousResults = process.env.CAROUSEL_RECHECK_FROM
  ? JSON.parse(await readFile(new URL('./' + process.env.CAROUSEL_RECHECK_FROM, import.meta.url), 'utf8')) : null;
const jobsByWidth = jobs.flatMap(theme => widths.map(width => {
  const previous = previousResults?.find(page => page.id === theme.id && page.width === width);
  const blocks = previous && !previous.error ? selectedBlocks.filter(handle => {
    const result = previous.blocks.find(block => block.handle === handle);
    return !result || !['pass', 'legacy-unsupported'].includes(result.outcome);
  }) : selectedBlocks;
  return { theme, width, blocks: theme.name === 'velour' ? blocks.filter(handle => ['slider', 'product-slideshow', 'product_coverflow'].includes(handle)) : blocks };
})).filter(job => job.blocks.length);
const output = process.env.CAROUSEL_REPORT_SUFFIX || 'installed-blocks';
const results = [];
let saved = Promise.resolve();
const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--disable-background-networking', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
  protocolTimeout: 45000,
}).catch(error => {
  console.error('Chrome launch failed: ' + error.message);
  process.exit(1);
});
const delay = time => new Promise(resolve => setTimeout(resolve, time));

function blockSelector(handle) {
  const order = ['slider','slide9','animated_hero','infinite_marquee','testimonials','product-slideshow','product_coverflow','slide2','slide4','slide5','slide7','slide8','slide11','slide12','product_story','shoppable_gallery','image_reveal'];
  const suite = {slider:'main','product-slideshow':'slideshow',product_coverflow:'3d'}[handle];
  return '[data-carousel-root][data-carousel-block-id$="audit_' + order.indexOf(handle) + '"]' +
    (suite ? ',[data-carousel-root][data-carousel-block-id$="carousel_suite_' + suite + '"]' : '');
}

async function preparePage(context) {
  const page = await context.newPage();
  await page.setRequestInterception(true);
  page.on('request', request => {
    const url = new URL(request.url());
    if (request.method() === 'POST' && url.pathname === '/apps/carousel/analytics') return request.respond({ status: 204 });
    return request.continue();
  });
  await page.goto(origin + '/password', { waitUntil: 'domcontentloaded', timeout: 35000 });
  if (await page.$('input[name="password"]')) {
    await page.type('input[name="password"]', password);
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 35000 }),
      page.$eval('form[action*="password"]', form => form.requestSubmit()),
    ]);
  }
  await page.emulateMediaFeatures(reduced);
  return page;
}

function inspect(root, profile) {
  const items = [...root.querySelectorAll(profile.items)];
  const rect = root.getBoundingClientRect();
  const findIndex = selector => items.findIndex(item => item.matches(selector));
  const identify = item => item?.querySelector('img')?.getAttribute('src') || item?.textContent.trim().slice(0, 120);
  const slideshow = root.matches('carousel-product-slideshow') ? root : root.querySelector('carousel-product-slideshow');
  const helix = root.querySelector('motion-helix-spiral');
  const story = root.querySelector('motion-depth-story');
  const accordion = root.querySelector('motion-hover-accordion');
  const testimonials = root.querySelector('motion-testimonials');
  const panel = root.querySelector('.active-product-display');
  let state;
  let ready;
  switch (profile.state) {
    case 'first': state = identify(items[0]); break;
    case 'active': state = findIndex('.active, .is-active'); break;
    case 'stack': state = findIndex('[aria-hidden="false"], .active, .is-active'); break;
    case 'orbit':
      state = panel?.classList.contains('show') ? panel.querySelector('h2')?.textContent.trim() : null;
      break;
    case 'slideshow': state = slideshow?.dataset.activeIndex; ready = slideshow?.ready === true; break;
    case 'helix': state = helix?.rotation; ready = Boolean(helix?.controller); break;
    case 'story': state = story?.activeIndex; ready = story?.dataset.ready === 'true'; break;
    case 'accordion':
      state = accordion?.activeIndex ?? items.findIndex(item => item.getAttribute('aria-expanded') === 'true' || item.querySelector('[aria-expanded="true"]'));
      ready = accordion?.dataset.ready === 'true';
      break;
    case 'testimonials': state = testimonials?.activeIndex; ready = testimonials?.dataset.ready === 'true'; break;
  }
  if (profile.ready) ready = root.dataset[profile.ready] === 'true';
  return {
    state,
    ready: ready ?? true,
    items: items.length,
    imageSources: [...root.querySelectorAll('img')].filter(image => image.currentSrc || image.getAttribute('src')).length,
    loadedImages: [...root.querySelectorAll('img')].filter(image => image.complete && image.naturalWidth > 0).length,
    dimensions: { width: Math.round(rect.width), height: Math.round(rect.height), left: Math.round(rect.left), right: Math.round(rect.right) },
    fits: rect.width > 0 && rect.height > 0 && rect.left >= -3 && rect.right <= document.documentElement.clientWidth + 3,
    invalidCopy: /translation missing:|missing translation:|liquid error/i.test(root.textContent),
  };
}

async function findControl(page, selector, click, allCandidates) {
  return page.$eval(selector, async (root, click, allCandidates) => {
    const candidates = [...root.querySelectorAll(click)];
    const first = candidates[0];
    if (!first) return { reason: 'control missing' };
    if (allCandidates) root.scrollIntoView({ block: 'center', behavior: 'instant' });
    else first.scrollIntoView({ block: 'center', behavior: 'instant' });
    await new Promise(resolve => setTimeout(resolve, 70));
    for (const candidate of allCandidates ? candidates : [first]) {
      const bounds = candidate.getBoundingClientRect();
      for (const [fx, fy] of [[.5,.5],[.25,.5],[.75,.5],[.5,.25],[.5,.75]]) {
        const x = bounds.left + bounds.width * fx;
        const y = bounds.top + bounds.height * fy;
        const hit = document.elementFromPoint(x, y);
        if (hit && candidate.contains(hit)) {
          return { x, y, tag: candidate.tagName, label: candidate.getAttribute('aria-label') || candidate.dataset.title || null };
        }
      }
    }
    const bounds = first.getBoundingClientRect();
    const hit = document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    const obstruction = hit ? [hit, hit.parentElement, hit.parentElement?.parentElement].filter(Boolean).map(element => ({
      tag: element.tagName, id: element.id, class: element.getAttribute('class'), role: element.getAttribute('role'),
    })) : [];
    return { reason: 'control did not receive pointer', bounds: bounds.toJSON(), obstruction };
  }, click, allCandidates);
}

async function runInteraction(page, selector, width, profile, before) {
  if (profile.state === 'marquee') {
    await page.$eval(selector, root => root.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.mouse.move(1, 1);
    await page.emulateMediaFeatures(noPreference);
    const state = await page.$eval(selector, async root => {
      const track = root.querySelector('.ms-marquee');
      if (!track) return { works: false, reason: 'track missing' };
      const first = getComputedStyle(track).transform;
      const animation = track.getAnimations()[0];
      const startTime = animation?.currentTime;
      await new Promise(resolve => setTimeout(resolve, 420));
      const second = getComputedStyle(track).transform;
      const animationName = getComputedStyle(track).animationName;
      return { works: animationName !== 'none' && (first !== second || Number(animation?.currentTime) > Number(startTime)), animationName, first, second, playState: animation?.playState };
    });
    await page.emulateMediaFeatures(reduced);
    return state;
  }
  if (profile.key) {
    if (width < 500 && process.env.CAROUSEL_TOUCH_GESTURES) {
      const control = await findControl(page, selector, profile.key, false);
      if (control.reason) return { works: false, input: 'touch swipe', ...control };
      const start = Math.min(width - 30, control.x + 65);
      const end = Math.max(30, start - 130);
      const touch = await page.touchscreen.touchStart(start, control.y);
      for (const progress of [.25, .5, .75, 1]) {
        await touch.move(start + (end - start) * progress, control.y);
      }
      await touch.end();
      await delay(180);
      const after = (await page.$eval(selector, inspect, profile)).state;
      return { works: after !== undefined && before.state !== after, input: 'touch swipe', before: before.state, after };
    }
    await page.$eval(selector, (root, key) => {
      const control = root.querySelector(key);
      control.scrollIntoView({ block: 'center', behavior: 'instant' });
      control.focus({ preventScroll: true });
    }, profile.key);
    await page.keyboard.press('ArrowRight');
    await delay(110);
    const after = (await page.$eval(selector, inspect, profile)).state;
    return { works: after !== undefined && before.state !== after, input: 'keyboard', before: before.state, after };
  }
  const control = await findControl(page, selector, profile.click, profile.state === 'orbit');
  if (control.reason) return { works: false, ...control };
  if (profile.state === 'link') {
    await page.$eval(selector, root => {
      root.dataset.auditLinkSeen = '';
      root.addEventListener('click', event => {
        const link = event.target.closest('a[href*="/products/"]');
        if (link && event.isTrusted) {
          event.preventDefault();
          root.dataset.auditLinkSeen = link.pathname;
        }
      }, { capture: true, once: true });
    });
  }
  if (width < 500) await page.touchscreen.tap(control.x, control.y);
  else await page.mouse.click(control.x, control.y);
  const input = width < 500 ? 'tap' : 'click';
  if (profile.state === 'link') {
    const path = await page.$eval(selector, root => root.dataset.auditLinkSeen);
    return { works: Boolean(path?.startsWith('/products/')), input, path };
  }
  await delay(90);
  const after = (await page.$eval(selector, inspect, profile)).state;
  return { works: after !== undefined && before.state !== after, input, before: before.state, after, label: control.label };
}

function verifyImage(root, profile) {
  const source = profile.background
    ? root.querySelector(profile.items)?.style.backgroundImage.match(/url\(["']?([^"')]+)/)?.[1]
    : [...root.querySelectorAll('img')].map(image => image.currentSrc || image.getAttribute('src')).find(Boolean);
  if (!source) return false;
  return new Promise(resolve => {
    const probe = new Image();
    const timeout = setTimeout(() => resolve(false), 1900);
    const finish = succeeded => { clearTimeout(timeout); resolve(succeeded); };
    probe.onload = () => finish(probe.naturalWidth > 0);
    probe.onerror = () => finish(false);
    probe.src = source;
  });
}

async function runBlock(page, width, handle, requests) {
  const profile = profiles[handle];
  const selector = blockSelector(handle);
  if (!await page.$(selector)) return { handle, label: profile.label, outcome: 'missing' };
  try {
    await page.$eval(selector, root => root.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const before = await page.$eval(selector, inspect, profile);
    const interaction = await runInteraction(page, selector, width, profile, before);
    const after = await page.$eval(selector, inspect, profile);
    const imageVerified = profile.image === false || after.loadedImages > 0 || before.loadedImages > 0 || await page.$eval(selector, verifyImage, profile);
    const asset = requests.find(request => request.file === profile.asset && request.status < 400);
    const findings = [];
    if (!before.ready) findings.push('runtime did not initialize');
    if (!before.fits) findings.push('block extends beyond the viewport or has no size');
    if (before.items < (profile.minimum ?? 2)) findings.push('expected test content is missing');
    if (!imageVerified) findings.push('no real image loaded');
    if (before.invalidCopy) findings.push('Liquid or translation error');
    if (!asset) findings.push('deployed asset response was not observed');
    if (!interaction.works) findings.push(interaction.reason || 'expected state did not change');
    return { handle, label: profile.label, outcome: findings.length ? 'review' : 'pass', before, imagesAfter: after.loadedImages, imageVerified, interaction, asset, findings };
  } catch (error) {
    return { handle, label: profile.label, outcome: 'test-error', error: error.message };
  }
}

async function runPage(page, theme, width, blocks) {
  const result = { ...theme, width, blocks: [], assetResponses: [], errors: [] };
  const onError = error => result.errors.push((error.stack || error.message).slice(0, 900));
  const onResponse = response => {
    const url = new URL(response.url());
    if (url.pathname.includes('/extensions/') && /carousel|slide-extension/.test(url.pathname)) {
      result.assetResponses.push({ file: url.pathname.split('/').at(-1), release: url.pathname.split('/').slice(0, 4).join('/'), status: response.status() });
    }
  };
  page.on('pageerror', onError);
  page.on('response', onResponse);
  try {
    if (process.env.CAROUSEL_WORKERS === '1') await page.bringToFront();
    await page.setViewport({ width, height: width < 500 ? 844 : 1000, hasTouch: width < 500 });
    const response = await page.goto(origin + '/?preview_theme_id=' + theme.previewId + '&carousel_qa=' + process.pid, { waitUntil: 'domcontentloaded', timeout: 28000 });
    result.status = response?.status();
    result.renderedThemeId = await page.evaluate(() => window.Shopify?.theme?.id);
    if (String(result.renderedThemeId) !== theme.previewId || !response?.ok()) throw new Error('Expected live theme preview did not load');
    if (theme.legacy) {
      result.blocks = blocks.map(handle => ({ handle, label: profiles[handle].label, outcome: 'legacy-unsupported' }));
    } else {
      await page.waitForFunction(() => document.readyState !== 'loading' && Boolean(document.querySelector('[data-carousel-root]')), { timeout: 6000 });
      for (const handle of blocks) result.blocks.push(await runBlock(page, width, handle, result.assetResponses));
      result.layout = await page.evaluate(() => ({ viewport: innerWidth, pageWidth: document.documentElement.scrollWidth,
        overflow: document.documentElement.scrollWidth > innerWidth + 2,
        headerVisible: Boolean(document.querySelector('header')?.getBoundingClientRect().height),
        footerVisible: Boolean(document.querySelector('footer')?.getBoundingClientRect().height),
        gallery: [...document.querySelectorAll('[data-carousel-layout="shoppable_gallery"]')].map(root => ({images: root.querySelectorAll('img').length, hotspots: root.querySelectorAll('.ms-hotspot').length})),
      }));
      if (process.env.CAROUSEL_CHECK_RENDER_PROXY) {
        result.proxy = await page.evaluate(async () => {
          const response = await fetch('/apps/carousel/billing-status', { signal: AbortSignal.timeout(20000) });
          const type = response.headers.get('content-type');
          const body = await response.text();
          const parsed = type?.includes('application/json') ? JSON.parse(body) : null;
          return { status: response.status, type, active: parsed?.active, plan: parsed?.plan };
        }).catch(error => ({ error: error.message }));
      }
    }
  } catch (error) {
    result.error = error.message;
  } finally {
    page.off('pageerror', onError);
    page.off('response', onResponse);
    result.errors = [...new Set(result.errors)];
    results.push(result);
    console.log(JSON.stringify({ name: theme.name, id: theme.id, width, status: result.status, passed: result.blocks.filter(x => x.outcome === 'pass').length, reviews: result.blocks.filter(x => !['pass', 'legacy-unsupported'].includes(x.outcome)).map(x => [x.handle, x.findings || x.error || x.outcome]), error: result.error }));
    saved = saved.then(() => writeFile(new URL('./' + output + '-results.json', import.meta.url), JSON.stringify(results, null, 2)));
    await saved;
  }
}

async function worker() {
  const context = await browser.createBrowserContext();
  try {
    const page = await preparePage(context);
    for (let job; (job = jobsByWidth.shift());) await runPage(page, job.theme, job.width, job.blocks);
  } finally {
    await context.close().catch(() => {});
  }
}

try {
  const workers = Math.min(Number(process.env.CAROUSEL_WORKERS || 2), jobsByWidth.length);
  const outcomes = await Promise.allSettled(Array.from({ length: workers }, worker));
  for (const outcome of outcomes) {
    if (outcome.status === 'rejected') {
      console.error(outcome.reason.message);
      process.exitCode = 1;
    }
  }
} finally {
  await browser.close().catch(() => {});
}

