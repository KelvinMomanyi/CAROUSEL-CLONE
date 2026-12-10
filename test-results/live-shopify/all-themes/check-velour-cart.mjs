import {writeFile} from 'node:fs/promises';
import {puppeteer} from 'file:///C:/Users/voke/AppData/Local/npm-cache/_npx/15c61037b1978c83/node_modules/chrome-devtools-mcp/out/Default/gen/src/third_party/browser.js';

const origin = 'https://newsliderapp.myshopify.com';
const slideshow = 'carousel-product-slideshow[data-carousel-block-id$="carousel_suite_slideshow"]';
const result = {};
const browser = await puppeteer.launch({executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true});
try {
  const page = await browser.newPage();
  await page.setRequestInterception(true);
  page.on('request', request => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/apps/carousel/analytics') return request.respond({status: 204});
    return request.continue();
  });
  await page.goto(origin + '/password', {waitUntil: 'domcontentloaded'});
  if (await page.$('input[name="password"]')) {
    await page.type('input[name="password"]', process.env.CAROUSEL_STOREFRONT_PASSWORD);
    await Promise.all([page.waitForNavigation({waitUntil: 'domcontentloaded'}), page.$eval('form[action*="password"]', form => form.requestSubmit())]);
  }
  await page.goto(origin + '/?preview_theme_id=190545461551', {waitUntil: 'domcontentloaded'});
  await page.waitForFunction(selector => document.querySelector(selector)?.ready, {timeout:15000}, slideshow);
  result.themeId = await page.evaluate(() => Shopify.theme.id);
  const getCart = () => page.evaluate(async () => {
    const {item_count, items} = await (await fetch('/cart.js')).json();
    return {count: item_count, items: items.map(({key, variant_id, quantity}) => ({key, variant_id, quantity}))};
  });
  const before = await getCart();
  result.cartBefore = before.count;
  if (before.count !== 0) throw new Error('Expected an empty isolated QA cart.');
  try {
    result.variantSelected = await page.$eval(slideshow, root => {
      root.querySelector('[data-next]').click();
      const card = root.querySelector('.is-active');
      const value = card.querySelector('[data-variant-id]');
      const button = card.querySelector('[data-add-button]');
      const start = value.value;
      for (const option of card.querySelectorAll('input[data-option-input]')) {
        if (!option.checked) option.click();
        if (!button.disabled && value.value !== start) break;
      }
      if (button.disabled) throw new Error('No available test variant.');
      return value.value;
    });
    const post = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/cart/add.js'), {timeout:15000});
    await page.$eval(slideshow + ' .is-active [data-add-button]', button => button.click());
    result.addStatus = (await post).status();
    await new Promise(resolve => setTimeout(resolve,1300));
    const after = await getCart();
    result.cartAfter = after.count;
    result.variantPresent = after.items.some(item => String(item.variant_id) === result.variantSelected);
    result.cartPath = new URL(page.url()).pathname;
  } finally {
    await page.evaluate(async () => {
      await fetch('/cart/clear.js',{method:'POST',headers:{Accept:'application/json'}});
    });
    result.cartAfterCleanup = (await getCart()).count;
  }
} catch (error) {
  result.error = error.message;
  process.exitCode = 1;
} finally {
  console.log(JSON.stringify(result));
  await writeFile(new URL('./velour-cart.json', import.meta.url), JSON.stringify(result,null,2));
  await browser.close().catch(() => {});
}
