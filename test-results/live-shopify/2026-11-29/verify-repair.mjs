import {writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {puppeteer} from 'file:///C:/Users/voke/AppData/Local/npm-cache/_npx/15c61037b1978c83/node_modules/chrome-devtools-mcp/out/Default/gen/src/third_party/browser.js';

const dir=path.dirname(fileURLToPath(import.meta.url));
const storefront='https://newsliderapp.myshopify.com';
const render='https://carousel-slider.onrender.com';
const password=process.env.CAROUSEL_STOREFRONT_PASSWORD;
const expectedPreviewBase=process.env.CAROUSEL_EXPECTED_PREVIEW_BASE;
const report=[];
const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
function record(result){report.push(result);console.log(JSON.stringify(result));}

try{
  const page=await browser.newPage();
  await page.setRequestInterception(true);
  page.on('request',r=>{
    if(r.method()==='POST'&&new URL(r.url()).pathname==='/apps/carousel/analytics') return r.respond({status:204});
    return r.continue();
  });
  await page.goto(storefront+'/password',{waitUntil:'domcontentloaded',timeout:60000});
  if(await page.$('input[name="password"]')){
    await page.type('input[name="password"]',password);
    await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded',timeout:60000}),page.$eval('form[action*="password"]',form=>form.requestSubmit())]);
  }
  const assets=new Set();
  for(const [name,id] of [['Dawn',177238245679],['Tinker',183757930799]]){
    for(const width of [1440,390]){
      const errors=[];
      const onError=e=>errors.push(e.message);
      page.on('pageerror',onError);
      await page.setViewport({width,height:960});
      const response=await page.goto(`${storefront}/?preview_theme_id=${id}`,{waitUntil:'domcontentloaded',timeout:60000});
      await page.waitForNetworkIdle({timeout:6000}).catch(()=>{});
      const result=await page.evaluate(()=>({
        theme:window.Shopify?.theme?.name,id:window.Shopify?.theme?.id,viewport:innerWidth,width:document.documentElement.scrollWidth,
        roots:document.querySelectorAll('[data-carousel-root]').length,
        missingTranslations:[...document.querySelectorAll('body *')].filter(e=>!e.childElementCount&&/missing translation:/i.test(e.textContent)).length,
        analytics:!!window.__carouselAnalytics,
        main:[...document.querySelectorAll('[data-shv-main-slider]')].map(root=>({height:root.offsetHeight,ready:root.dataset.shvMainInitialized==='true'})),
        assets:[...new Set([...document.querySelectorAll('script[src],link[href],[data-cart-script]')].map(e=>e.src||e.href||e.dataset.cartScript).filter(url=>url.includes('/extensions/')&&/\/carousel-(slider|storefront)/.test(url)))],
      }));
      result.assets.forEach(url=>assets.add(url));
      const navigation=await page.evaluate(()=>{
        const main=[...document.querySelectorAll('[data-shv-main-slider]')];
        const firstSlide=root=>root.querySelector('.shv-slider-track .shv-slide')?.textContent.trim();
        const before=main.map(firstSlide);
        main.at(-1)?.querySelector('.shv-nav-next')?.click();
        return {nextChangesLast:main.length>0&&firstSlide(main.at(-1))!==before.at(-1),otherInstanceUnchanged:main.length<2||firstSlide(main[0])===before[0]};
      });
      record({kind:'storefront',name,expectedId:id,width,status:response.status(),...result,assets:result.assets.length,navigation,errors});
      page.off('pageerror',onError);
    }
  }
  const responses=await Promise.all([...assets].map(async url=>{try{const r=await fetch(url,{signal:AbortSignal.timeout(15000)});return{url,status:r.status};}catch(e){return{url,error:e.message};}}));
  record({kind:'cdn',count:responses.length,ok:responses.filter(x=>x.status===200).length,failures:responses.filter(x=>x.status!==200),bases:[...new Set([...assets].map(x=>x.split('/assets/')[0]))]});
  const proxy=await page.evaluate(async()=>{
    const response=await fetch('/apps/carousel/billing-status',{signal:AbortSignal.timeout(30000)});
    const contentType=response.headers.get('content-type');
    return {kind:'proxy',status:response.status,contentType,json:contentType?.includes('json')?await response.json():null};
  }).catch(e=>({kind:'proxy',error:e.message}));
  record(proxy);
  const h=await page.goto(render+'/preview/carousel_slider',{waitUntil:'domcontentloaded',timeout:60000});
  const markup=await h.text();
  record({kind:'render',status:h.status(),expectedBuild:markup.includes(expectedPreviewBase),accessibleCart:markup.includes('class="shv-add-to-cart-btn" aria-label="Add to cart"')});
}catch(e){record({kind:'verification-error',message:e.message});process.exitCode=1;}
finally{await browser.close();await writeFile(path.join(dir,'repair-verification.json'),JSON.stringify(report,null,2));}
