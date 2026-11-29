import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {puppeteer} from 'file:///C:/Users/voke/AppData/Local/npm-cache/_npx/15c61037b1978c83/node_modules/chrome-devtools-mcp/out/Default/gen/src/third_party/browser.js';

const dir=path.dirname(fileURLToPath(import.meta.url));
const origin='https://newsliderapp.myshopify.com';
const password=process.env.CAROUSEL_STOREFRONT_PASSWORD;
if(!password)throw new Error('Provide CAROUSEL_STOREFRONT_PASSWORD in the process environment.');
const results=[];
const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
try {
  const page=await browser.newPage();
  await page.setViewport({width:1440,height:1000});
  await page.goto(origin+'/password',{waitUntil:'domcontentloaded',timeout:60000});
  const field=await page.$('input[name="password"]');
  if(field){
    await field.type(password);
    await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded',timeout:60000}),page.$eval('form[action*="password"]',f=>f.requestSubmit())]);
  }
  if(new URL(page.url()).pathname==='/password')throw new Error('Storefront password was not accepted.');
  console.log(JSON.stringify({kind:'authentication',success:true}));
  for(const [name,id] of [['dawn','177238245679'],['tinker','183757930799']]){
    for(const width of [1440,390]){
      const errors=[],failed=[];
      const onError=e=>errors.push(String(e));
      const onResponse=r=>{if(r.status()>=400)failed.push({status:r.status(),url:r.url().split('?')[0]});};
      page.on('pageerror',onError);page.on('response',onResponse);
      await page.setViewport({width,height:1000});
      const response=await page.goto(`${origin}/?preview_theme_id=${id}`,{waitUntil:'networkidle2',timeout:60000});
      await new Promise(r=>setTimeout(r,3500));
      // Reveal lazy content before checking its images and taking screenshots.
      await page.evaluate(async()=>{const height=Math.min(document.documentElement.scrollHeight,50000);for(let y=0;y<height;y+=800){window.scrollTo(0,y);await new Promise(r=>setTimeout(r,80));}window.scrollTo(0,0);});
      await new Promise(r=>setTimeout(r,1200));
      const result={kind:'theme-render',name,width,expectedTheme:id,status:response.status(),url:page.url(),...await page.evaluate(()=>({
        theme:window.Shopify?.theme,
        password:!!document.querySelector('input[name="password"]'),
        pageWidth:document.documentElement.scrollWidth,
        pageHeight:document.documentElement.scrollHeight,
        viewport:innerWidth,
        roots:[...document.querySelectorAll('[data-carousel-root]')].map(r=>({id:r.id,layout:r.dataset.carouselLayout,width:r.clientWidth,height:r.clientHeight,ready:Object.fromEntries(Object.entries(r.dataset).filter(([k])=>/ready|initialized/i.test(k))),text:r.innerText.trim().slice(0,100),forms:r.querySelectorAll('form[action*="cart"]').length})),
        liquidErrors:[...document.querySelectorAll('body *')].filter(e=>e.childElementCount===0&&/Liquid (error|syntax error)|translation missing/i.test(e.textContent)).slice(0,15).map(e=>e.textContent.slice(0,300)),
        extensionAssets:[...document.scripts].map(s=>s.src).filter(s=>s.includes('fbbe315f')||/carousel-analytics|slider-main|motion-helix/.test(s)),
        brokenImages:[...document.images].filter(i=>i.complete&&!i.naturalWidth&&i.currentSrc).map(i=>({src:i.currentSrc,inCarousel:!!i.closest('[data-carousel-root]')})),
      })),errors,failed};
      console.log(JSON.stringify(result));results.push(result);
      await fs.writeFile(path.join(dir,'storefront-audit.json'),JSON.stringify(results,null,2));
      await page.screenshot({path:path.join(dir,`storefront-${name}-${width}.png`),fullPage:false,captureBeyondViewport:false}).catch(e=>console.log(JSON.stringify({kind:'screenshot-error',name,width,error:e.message})));
      page.off('pageerror',onError);page.off('response',onResponse);
    }
  }
  const proxy=await page.evaluate(async()=>{try{const r=await fetch('/apps/carousel/billing-status',{redirect:'follow'});return{kind:'billing-proxy',status:r.status,url:r.url,type:r.headers.get('content-type'),body:(await r.text()).slice(0,1500)};}catch(e){return{kind:'billing-proxy',error:String(e)};}});
  results.push(proxy);console.log(JSON.stringify(proxy));
}finally{await browser.close();await fs.writeFile(path.join(dir,'storefront-audit.json'),JSON.stringify(results,null,2));}
