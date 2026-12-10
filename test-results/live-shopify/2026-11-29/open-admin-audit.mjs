import {puppeteer} from 'file:///C:/Users/voke/AppData/Local/npm-cache/_npx/15c61037b1978c83/node_modules/chrome-devtools-mcp/out/Default/gen/src/third_party/browser.js';

const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: false,
  defaultViewport: null,
  args: ['--window-size=1440,950'],
});
console.log(browser.wsEndpoint());
const [page] = await browser.pages();
await page.goto('https://newsliderapp.myshopify.com/admin/themes/179788644655/editor', {
  waitUntil: 'domcontentloaded', timeout: 60000,
}).catch(error => console.log(error.message));
console.log('Shopify Admin opened in an isolated Chrome window.');
await new Promise(resolve => browser.once('disconnected', resolve));
