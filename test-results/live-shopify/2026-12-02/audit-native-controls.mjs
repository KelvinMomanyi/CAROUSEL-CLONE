import { writeFile } from 'node:fs/promises';
import { puppeteer } from 'file:///C:/Users/voke/AppData/Local/npm-cache/_npx/15c61037b1978c83/node_modules/chrome-devtools-mcp/out/Default/gen/src/third_party/browser.js';
import { readAuditPassword, openAuthenticatedPage } from './audit-browser.mjs';
const password = await readAuditPassword();
const directory = new URL('./', import.meta.url);
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const results = [];
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function inspect(page) {
  return page.evaluate(() => {
    const visible = node => { const rect = node.getBoundingClientRect(); const style = getComputedStyle(node); return rect.width > 0 && rect.height > 0 && rect.right > 0 && rect.left < innerWidth && rect.bottom > 0 && rect.top < innerHeight && style.visibility !== 'hidden' && style.display !== 'none'; };
    return { path: location.pathname, bodyClass: document.body.className,
      searchInputs: [...document.querySelectorAll('input[type="search"],input[name="q"]')].filter(visible).map(node => ({ placeholder: node.placeholder, name: node.name })),
      openDetails: [...document.querySelectorAll('header details[open],header-drawer details[open]')].map(node => node.id || node.className),
      panels: [...document.querySelectorAll('dialog,aside,[role="dialog"],[aria-modal="true"],.drawer,.sidebar,.modal,[class*="menu-drawer"],[class*="search-drawer"]')].filter(visible).slice(0, 12)
        .map(node => ({ tag: node.tagName, id: node.id, class: String(node.className).slice(0, 140), ariaHidden: node.getAttribute('aria-hidden'), open: node.hasAttribute('open') })),
    };
  });
}
try {
  for (const [theme, id] of [['Velour published baseline','184701124911'],['Velour app preview','190545461551']]) {
    const { context, page } = await openAuthenticatedPage(browser, password);
    try {
      for (const width of [1440, 390]) {
        await page.setViewport({ width, height: width < 500 ? 844 : 1000, hasTouch: width < 500 });
        for (const kind of ['menu','search','cart']) {
          const errors = [];
          const listener = error => errors.push((error.stack || error.message).slice(0, 700));
          page.on('pageerror', listener);
          const response = await page.goto('https://newsliderapp.myshopify.com/?preview_theme_id=' + id, { waitUntil: 'networkidle2', timeout: 45000 });
          const before = await inspect(page);
          const candidate = await page.evaluate(kind => {
            const nodes = [...document.querySelectorAll('header button,header summary,header a')];
            const match = nodes.find(node => {
              const rect = node.getBoundingClientRect();
              if (rect.width <= 0 || rect.height <= 0 || rect.left < 0 || rect.right > innerWidth || getComputedStyle(node).visibility === 'hidden') return false;
              const description = [node.getAttribute('aria-label'),node.getAttribute('aria-controls'),node.getAttribute('href'),node.id,String(node.className),node.getAttribute('title')].join(' ');
              if (kind === 'menu' && node.tagName === 'A') return false;
              return (kind === 'menu' ? /menu|hamburger/i : kind === 'search' ? /search/i : /cart/i).test(description);
            });
            if (!match) return { found: false };
            match.dataset.auditNativeTarget = 'true';
            const rect = match.getBoundingClientRect();
            const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
            return { found: true, tag: match.tagName, label: match.getAttribute('aria-label'), href: match.getAttribute('href'), hitTarget: Boolean(hit && match.contains(hit)) };
          }, kind);
          if (candidate.found) {
            if (width < 500) await page.tap('[data-audit-native-target]');
            else await page.click('[data-audit-native-target]');
            await pause(900);
          }
          const after = await inspect(page);
          const record = { theme, id, width, kind, status: response.status(), candidate, before, after, errors };
          results.push(record);
          console.log(JSON.stringify(record));
          await page.screenshot({ path: new URL('native-' + id + '-' + width + '-' + kind + '.png', directory).pathname.replace(/^\/([A-Za-z]:)/, '$1'), fullPage: false });
          page.off('pageerror', listener);
          await writeFile(new URL('native-control-results.json', directory), JSON.stringify({ at: new Date().toISOString(), results }, null, 2));
        }
      }
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
