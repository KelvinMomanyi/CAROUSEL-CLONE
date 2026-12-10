import { readFile, writeFile } from 'node:fs/promises';
import { puppeteer } from 'file:///C:/Users/voke/AppData/Local/npm-cache/_npx/15c61037b1978c83/node_modules/chrome-devtools-mcp/out/Default/gen/src/third_party/browser.js';

const directory = new URL('./', import.meta.url);
const source = await readFile(new URL('../../../app/routes/app._index.jsx', directory), 'utf8');
const handles = [...source.matchAll(/handle: "([\w-]+)"/g)].map(match => match[1]);
const queue = handles.flatMap(handle => [1440, 390].map(width => ({ handle, width })));
const results = [];
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
try {
  await Promise.all(Array.from({ length: 3 }, async () => {
    const page = await browser.newPage();
    for (let job; (job = queue.shift());) {
      const { handle, width } = job;
      const errors = [];
      const failedAssets = [];
      const onError = error => errors.push(error.message);
      const onResponse = response => {
        if (response.status() >= 400 && new URL(response.url()).pathname.startsWith('/preview-assets/')) {
          failedAssets.push({ path: new URL(response.url()).pathname, status: response.status() });
        }
      };
      page.on('pageerror', onError);
      page.on('response', onResponse);
      try {
        await page.setViewport({ width, height: width < 500 ? 844 : 1000, isMobile: width < 500, hasTouch: width < 500 });
        const response = await page.goto('https://carousel-slider.onrender.com/preview/' + handle, { waitUntil: 'networkidle2', timeout: 45000 });
        const state = await page.evaluate(() => ({
          viewport: innerWidth,
          pageWidth: document.documentElement.scrollWidth,
          horizontalOverflow: document.documentElement.scrollWidth > innerWidth + 2,
          roots: [...document.querySelectorAll('[data-carousel-root]')].map(root => {
            const rect = root.getBoundingClientRect();
            return { layout: root.dataset.carouselLayout, width: Math.round(rect.width), height: Math.round(rect.height), fits: rect.width > 0 && rect.height > 0 && rect.left >= -2 && rect.right <= innerWidth + 2 };
          }),
          translationError: /missing translation:|translation missing:|liquid error/i.test(document.body.innerText),
          assets: [...document.querySelectorAll('script[src],link[rel="stylesheet"][href]')].map(node => node.src || node.href).filter(url => url.includes('/preview-assets/')),
        }));
        const record = { kind: 'public-demo-only', handle, width, status: response.status(), ...state, errors, failedAssets };
        results.push(record);
        console.log(JSON.stringify({ handle, width, status: record.status, overflow: state.horizontalOverflow, roots: state.roots, errors: errors.length, failedAssets: failedAssets.length }));
        if (state.horizontalOverflow || errors.length || state.roots.some(root => !root.fits)) {
          await page.screenshot({ path: new URL('demo-' + handle + '-' + width + '.png', directory).pathname.replace(/^\/([A-Za-z]:)/, '$1'), fullPage: false });
        }
      } catch (error) {
        results.push({ kind: 'public-demo-only', handle, width, error: error.message, errors, failedAssets });
        console.log(JSON.stringify({ handle, width, error: error.message }));
      } finally {
        page.off('pageerror', onError);
        page.off('response', onResponse);
      }
    }
    await page.close();
  }));
} finally {
  await browser.close();
  await writeFile(new URL('public-demo-results.json', directory), JSON.stringify({ at: new Date().toISOString(), results }, null, 2));
}
