import { createInterface } from 'node:readline';

export async function readAuditPassword() {
  let password = process.env.CAROUSEL_STOREFRONT_PASSWORD;
  if (!password) {
    if (process.stdin.isTTY) process.stdin.setRawMode(true);
    const input = createInterface({ input: process.stdin, terminal: false });
    for await (const line of input) {
      password = JSON.parse(line).password;
      input.close();
      break;
    }
    if (process.stdin.isTTY) process.stdin.setRawMode(false);
    process.stdin.pause();
  }
  if (!password) throw new Error('Provide the storefront password on stdin.');
  return password;
}

export async function openAuthenticatedPage(browser, password) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  await page.setRequestInterception(true);
  page.on('request', request => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/apps/carousel/analytics') {
      return request.respond({ status: 204 });
    }
    return request.continue();
  });
  await page.goto('https://newsliderapp.myshopify.com/password', { waitUntil: 'domcontentloaded', timeout: 45000 });
  const field = await page.$('input[name="password"]');
  if (field) {
    await field.type(password);
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 45000 }),
      page.$eval('form[action*="password"]', form => form.requestSubmit()),
    ]);
  }
  if (await page.$('input[name="password"]')) throw new Error('Storefront password was rejected.');
  return { context, page };
}
