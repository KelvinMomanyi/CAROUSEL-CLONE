import fs from 'node:fs/promises';
import path from 'node:path';
import { puppeteer } from 'file:///C:/Users/voke/AppData/Local/npm-cache/_npx/15c61037b1978c83/node_modules/chrome-devtools-mcp/out/Default/gen/src/third_party/browser.js';

const dir = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const targets = [
  ['dawn', 'https://newsliderapp.myshopify.com/?preview_theme_id=177238245679'],
  ['tinker', 'https://newsliderapp.myshopify.com/?preview_theme_id=183757930799'],
  ['app-preview', 'https://carousel-slider.onrender.com/preview/carousel_slider'],
  ['render-home', 'https://carousel-slider.onrender.com/'],
  ['billing-proxy', 'https://newsliderapp.myshopify.com/apps/carousel/billing-status'],
];
const browser = await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true, args:['--no-first-run']});
const results=[];
try {
  for(const [name,url] of targets) {
    const page=await browser.newPage();
    await page.setViewport({width:1440,height:1000});
    const errors=[];
    page.on('pageerror', e=>errors.push(String(e)));
    try {
      const response=await page.goto(url,{waitUntil:'networkidle2',timeout:60000});
      const result={name,status:response.status(),url:page.url(),...await page.evaluate(()=>({title:document.title,text:document.body.innerText.slice(0,1200),password:!!document.querySelector('input[type="password"]'),roots:[...document.querySelectorAll('[data-carousel-root]')].map(r=>({id:r.id,layout:r.dataset.carouselLayout,width:r.clientWidth,height:r.clientHeight})),assets:[...document.scripts].map(s=>s.src).filter(s=>/carousel|slider|extensions/.test(s))})),errors};
      if(name==='dawn'||name==='tinker')await page.screenshot({path:path.join(dir,`${name}-initial.png`),fullPage:true});
      console.log(JSON.stringify(result));
      results.push(result);
    }catch(e){const result={name,error:String(e),errors}; results.push(result);console.log(JSON.stringify(result));}
    await page.close();
  }
} finally {await browser.close();await fs.writeFile(path.join(dir,'render-probe.json'),JSON.stringify(results,null,2));}
