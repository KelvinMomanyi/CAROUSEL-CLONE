import { writeFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { puppeteer } from 'file:///C:/Users/voke/AppData/Local/npm-cache/_npx/15c61037b1978c83/node_modules/chrome-devtools-mcp/out/Default/gen/src/third_party/browser.js';

const directory = new URL('./', import.meta.url);
const origin = 'https://newsliderapp.myshopify.com';
let password = process.env.CAROUSEL_STOREFRONT_PASSWORD;
if (process.argv.includes('--password-stdin')) {
  if (process.stdin.isTTY) process.stdin.setRawMode(true);
  const input = createInterface({ input: process.stdin, terminal: false });
  for await (const line of input) {
    password = JSON.parse(line).password;
    input.close();
    break;
  }
  if (process.stdin.isTTY) process.stdin.setRawMode(false);
  process.stdin.pause();
  if (!password) throw new Error('A storefront password must be supplied on stdin.');
}
const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--disable-background-networking', '--no-first-run'],
});
const results = [];
const targets = [
  ['published', origin + '/'],
  ['dawn', origin + '/?preview_theme_id=177238245679'],
  ['tinker', origin + '/?preview_theme_id=183757930799'],
  ['horizon', origin + '/?preview_theme_id=190543462703'],
  ['development', origin + '/?preview_theme_id=190545461551'],
  ['render-preview', 'https://carousel-slider.onrender.com/preview/carousel_slider'],
  ['render-home', 'https://carousel-slider.onrender.com/'],
];
try {
  if (password) {
    const login = await browser.newPage();
    await login.goto(origin + '/password', { waitUntil: 'domcontentloaded', timeout: 45000 });
    const input = await login.$('input[name="password"]');
    if (input) {
      await input.type(password);
      await Promise.all([
        login.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 45000 }),
        login.$eval('form[action*="password"]', form => form.requestSubmit()),
      ]);
    }
    console.log(JSON.stringify({ kind: 'authentication', accepted: !await login.$('input[name="password"]') }));
    await login.close();
  }
  for (const [name, url] of targets) {
    const page = await browser.newPage();
    const errors = [];
    const assetErrors = [];
    await page.setViewport({ width: 1440, height: 1000 });
    await page.setRequestInterception(true);
    page.on('request', request => {
      if (request.method() === 'POST' && new URL(request.url()).pathname === '/apps/carousel/analytics') {
        return request.respond({ status: 204 });
      }
      return request.continue();
    });
    page.on('pageerror', error => errors.push({ message: error.message, stack: error.stack?.slice(0, 1200) }));
    page.on('response', response => {
      if (response.status() >= 400 && /carousel|slider|motion/.test(new URL(response.url()).pathname)) {
        assetErrors.push({ url: response.url().split('?')[0], status: response.status() });
      }
    });
    try {
      const started = Date.now();
      const response = await page.goto(url, { waitUntil: 'networkidle2', timeout: 45000 });
      const state = await page.evaluate(() => ({
        passwordProtected: Boolean(document.querySelector('input[name="password"]')),
        path: location.pathname,
        title: document.title,
        theme: window.Shopify?.theme,
        viewport: innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        roots: [...document.querySelectorAll('[data-carousel-root]')].map(root => ({
          layout: root.dataset.carouselLayout,
          id: root.dataset.carouselBlockId,
          width: Math.round(root.getBoundingClientRect().width),
          height: Math.round(root.getBoundingClientRect().height),
          initialized: root.dataset.shvMainInitialized,
        })),
        assets: [...document.querySelectorAll('script[src],link[rel="stylesheet"][href]')]
          .map(node => node.src || node.href).filter(value => /carousel|slider|motion/.test(value)),
        liquidError: /liquid error|missing translation:|translation missing:/i.test(document.body.innerText),
      }));
      const record = { name, url, status: response.status(), durationMs: Date.now() - started, ...state, errors, assetErrors };
      results.push(record);
      console.log(JSON.stringify(record));
      await page.screenshot({ path: new URL(name + '-desktop.png', directory).pathname.replace(/^\/([A-Za-z]:)/, '$1'), fullPage: false });
    } catch (error) {
      const record = { name, error: error.message, errors, assetErrors };
      results.push(record);
      console.log(JSON.stringify(record));
    } finally {
      await page.close();
      await writeFile(new URL('live-probe.json', directory), JSON.stringify({ at: new Date().toISOString(), results }, null, 2));
    }
  }
} finally {
  await browser.close();
}
