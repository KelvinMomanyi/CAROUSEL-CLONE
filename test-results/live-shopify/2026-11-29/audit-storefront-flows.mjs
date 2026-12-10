import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {puppeteer} from 'file:///C:/Users/voke/AppData/Local/npm-cache/_npx/15c61037b1978c83/node_modules/chrome-devtools-mcp/out/Default/gen/src/third_party/browser.js';
const dir=path.dirname(fileURLToPath(import.meta.url));
const origin='https://newsliderapp.myshopify.com';
const results=[];
const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
function record(result){results.push(result);console.log(JSON.stringify(result));}
try{
  const page=await browser.newPage();
  page.setDefaultTimeout(20000);
  const resourceFailures=[];
  page.on('requestfailed',r=>{if(r.url().includes('/extensions/'))resourceFailures.push({url:r.url().split('?')[0],error:r.failure()?.errorText});});
  await page.goto(origin+'/password',{waitUntil:'domcontentloaded',timeout:60000});
  if(await page.$('input[name="password"]')){
    await page.type('input[name="password"]',process.env.CAROUSEL_STOREFRONT_PASSWORD);
    await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded',timeout:60000}),page.$eval('form[action*="password"]',f=>f.requestSubmit())]);
  }
  await page.goto(origin+'/?preview_theme_id=177238245679',{waitUntil:'domcontentloaded',timeout:60000});
  await new Promise(r=>setTimeout(r,4000));
  const inventory=await page.evaluate(()=>{
    const roots=[...document.querySelectorAll('[data-carousel-root]')];
    const original=roots.find(r=>r.id.includes('carousel_slider_slider_4nTrAm'));
    return{kind:'asset-inventory',theme:Shopify.theme.name,uniqueAssets:[...new Set([...document.querySelectorAll('script[src],link[href]')].map(e=>e.src||e.href).filter(u=>u.includes('/extensions/')))],originalSection:original?.closest('[id^="shopify-section-"]')?.id,translationMessages:[...document.querySelectorAll('body *')].filter(e=>!e.childElementCount&&/missing translation:/i.test(e.textContent)).map(e=>e.textContent.slice(0,160)).slice(0,25),analyticsLoaded:!!window.__carouselAnalytics,mainInitialized:roots.filter(r=>r.dataset.carouselLayout==='slider-main').map(r=>r.dataset.shvMainInitialized||false)};
  });record(inventory);
  const assets=await Promise.all(inventory.uniqueAssets.map(async url=>{try{const r=await fetch(url,{signal:AbortSignal.timeout(30000)});return{url,status:r.status,type:r.headers.get('content-type')};}catch(e){return{url,error:e.message};}}));
  record({kind:'extension-asset-responses',assets,resourceFailures});
  if(inventory.originalSection){
    const section=await page.evaluate(async id=>{const r=await fetch('/?section_id='+encodeURIComponent(id.replace('shopify-section-','')));const html=await r.text();const doc=new DOMParser().parseFromString(html,'text/html');return{kind:'original-section-isolation',status:r.status,roots:doc.querySelectorAll('[data-carousel-root]').length,slides:doc.querySelectorAll('[data-carousel-slide]').length,includesAudit:html.includes('audit_0'),text:doc.body.innerText?.slice(0,120)||doc.body.textContent.slice(0,120)};},inventory.originalSection);record(section);
  }
  const rootHandle=await page.$('[data-carousel-layout="slider-main"]');
  if(rootHandle){await rootHandle.scrollIntoView();await page.screenshot({path:path.join(dir,'storefront-dawn-broken-slider.png'),captureBeyondViewport:false});}
  const cartBefore=await page.evaluate(async()=>{const r=await fetch('/cart.js');const c=await r.json();return{count:c.item_count,items:c.items.map(i=>({id:i.variant_id,key:i.key,quantity:i.quantity}))};});
  const button=await page.$('[data-carousel-layout="slider-07"] form button[type="submit"]:not(:disabled)');
  if(button){
    const variant=await page.$eval('[data-carousel-layout="slider-07"] form input[name="id"]',i=>i.value);
    await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded',timeout:60000}),button.click()]);
    const after=await page.evaluate(async()=>{const r=await fetch('/cart.js');const c=await r.json();return{count:c.item_count,items:c.items.map(i=>({id:i.variant_id,key:i.key,quantity:i.quantity}))};});
    record({kind:'native-add-to-cart',expectedVariant:variant,beforeCount:cartBefore.count,afterCount:after.count,url:page.url(),variantPresent:after.items.some(i=>String(i.id)===variant)});
    // Restore only quantities changed by this isolated browser session.
    for(const item of after.items){const previous=cartBefore.items.find(i=>i.key===item.key);if((previous?.quantity||0)!==item.quantity)await page.evaluate(async({key,quantity})=>{await fetch('/cart/change.js',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:key,quantity})});},{key:item.key,quantity:previous?.quantity||0});}
    record(await page.evaluate(async()=>{const c=await(await fetch('/cart.js')).json();return{kind:'cart-cleanup',count:c.item_count};}));
  }else record({kind:'native-add-to-cart',skipped:'No enabled native app cart button found.'});
  for(const [name,id] of [['dawn','177238245679'],['tinker','183757930799']]){
    const r=await page.goto(origin+'/?preview_theme_id='+id,{waitUntil:'domcontentloaded',timeout:60000});
    record({kind:'desktop-recheck',name,status:r.status(),...await page.evaluate(()=>({theme:window.Shopify?.theme?.name,rootCount:document.querySelectorAll('[data-carousel-root]').length,bodyText:document.body.innerText.slice(-400)}))});
  }
  const proxy=await page.evaluate(async()=>{const r=await fetch('/apps/carousel/billing-status',{signal:AbortSignal.timeout(45000)});const html=await r.text();let body=html;if(!r.headers.get('content-type')?.includes('json')){const d=new DOMParser().parseFromString(html,'text/html');d.querySelectorAll('script,style').forEach(n=>n.remove());body=d.body.textContent.trim().slice(-1000);}return{kind:'billing-proxy-recheck',status:r.status,type:r.headers.get('content-type'),body};}).catch(e=>({kind:'billing-proxy-recheck',error:e.message}));record(proxy);
}catch(e){record({kind:'audit-error',error:e.message});process.exitCode=1;}finally{await browser.close();await fs.writeFile(path.join(dir,'storefront-flow-audit.json'),JSON.stringify(results,null,2));}
