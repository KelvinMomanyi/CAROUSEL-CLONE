import {writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {puppeteer} from 'file:///C:/Users/voke/AppData/Local/npm-cache/_npx/15c61037b1978c83/node_modules/chrome-devtools-mcp/out/Default/gen/src/third_party/browser.js';

const origin='https://newsliderapp.myshopify.com';
const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const results=[];
function record(result){results.push(result);console.log(JSON.stringify(result));}
try{
  const page=await browser.newPage();
  await page.setRequestInterception(true);
  const analytics=[];
  page.on('request',r=>{
    if(r.method()==='POST'&&new URL(r.url()).pathname==='/apps/carousel/analytics'){
      analytics.push(r.postData());
      return r.respond({status:204});
    }
    return r.continue();
  });
  await page.goto(origin+'/password',{waitUntil:'domcontentloaded',timeout:60000});
  if(await page.$('input[name="password"]')){
    await page.type('input[name="password"]',process.env.CAROUSEL_STOREFRONT_PASSWORD);
    await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded',timeout:60000}),page.$eval('form[action*="password"]',f=>f.requestSubmit())]);
  }
  await page.setViewport({width:390,height:900});
  for(const [name,id] of [['Dawn',177238245679],['Tinker',183757930799]]){
    await page.goto(origin+'/?preview_theme_id='+id,{waitUntil:'domcontentloaded',timeout:60000});
    await page.waitForFunction(()=>document.querySelector('[data-shv-main-slider]')?.dataset.shvMainInitialized==='true',{timeout:15000});
    await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
    const checks=await page.evaluate(()=>{
      const main=document.querySelector('[data-shv-main-slider]');
      const action=main.querySelector('.shv-slide .shv-add-to-cart-btn');
      const helix=document.querySelector('motion-helix-spiral');
      const controller=helix.controller;
      const parent=helix.parentNode;
      const sibling=helix.nextSibling;
      helix.remove();parent.insertBefore(helix,sibling);
      const rotation=helix.rotation;
      helix.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
      return {mobileActionName:action?.getAttribute('aria-label'),coverflowReconnected:controller.signal.aborted&&helix.controller!==controller&&!helix.controller.signal.aborted&&rotation!==helix.rotation};
    });
    await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'no-preference'}]);
    const focusPause=await page.evaluate(async()=>{
      const root=document.querySelector('[data-carousel-layout="slider-09"]');
      const next=root.querySelector('.arrows-next');
      const current=()=>root.querySelector('.item.active .title')?.textContent;
      root.dispatchEvent(new MouseEvent('mouseenter'));
      next.focus({preventScroll:true});
      const before=current();
      root.dispatchEvent(new MouseEvent('mouseleave'));
      await new Promise(r=>setTimeout(r,5400));
      return {paused:current()===before,focusInside:root.contains(document.activeElement)};
    });
    const editor=await page.evaluate(async()=>{
      const slider=[...document.querySelectorAll('[data-shv-main-slider]')].at(-1);
      const oldSection=slider.closest('[id^="shopify-section-"]');
      const id=oldSection.id;
      const path=new URL(location.href);path.searchParams.set('section_id',id.slice('shopify-section-'.length));
      const response=await fetch(path);
      if(!response.ok)return {status:response.status};
      const doc=new DOMParser().parseFromString(await response.text(),'text/html');
      const replacement=doc.getElementById(id);
      if(!replacement)return {status:response.status,found:false};
      oldSection.dispatchEvent(new CustomEvent('shopify:section:unload',{bubbles:true}));
      oldSection.replaceWith(replacement);
      replacement.dispatchEvent(new CustomEvent('shopify:section:load',{bubbles:true}));
      const root=replacement.querySelector('[data-shv-main-slider]');
      const first=()=>root.querySelector('.shv-slider-track .shv-slide').textContent;
      const before=first();root.querySelector('.shv-nav-next').click();
      return {status:response.status,initialized:root.dataset.shvMainInitialized==='true',navigationWorks:before!==first()};
    });
    record({kind:'interactions',name,...checks,focusPause,editor});
    const cart=await page.evaluate(async()=>{
      const root=document.querySelector('carousel-product-slideshow');
      const form=root?.querySelector('form[data-product-form]');
      if(!form)return {found:false};
      const product=form.closest('[data-slide]');
      product.querySelector('[data-activate]').click();
      const choices=[...product.querySelectorAll('[data-option-input]')];
      const beforeVariant=form.querySelector('[data-variant-id]').value;
      let variantChanged=false;
      for(const option of choices){
        if(option.checked)continue;
        option.click();
        const available=form.querySelector('[data-add-button]:not(:disabled)');
        if(available&&form.querySelector('[data-variant-id]').value!==beforeVariant){variantChanged=true;break;}
      }
      const button=form.querySelector('[data-add-button]');
      const id=form.querySelector('[data-variant-id]').value;
      if(button.disabled)return {found:true,variantChanged,disabled:true};
      const cartData=async()=>await(await fetch('/cart.js')).json();
      const before=await cartData();
      const badge=()=>document.querySelector('#cart-icon-bubble, cart-icon')?.textContent.trim();
      const badgeBefore=badge();
      try{
        const submitted=new Promise(resolve=>{
          root.addEventListener('cart:refresh',()=>resolve(true),{once:true});
          setTimeout(()=>resolve(false),5500);
        });
        button.click();
        const event=await submitted;
        const after=await cartData();
        return {found:true,variantChanged,success:event&&after.item_count===before.item_count+1&&after.items.some(item=>String(item.variant_id)===id),cartBefore:before.item_count,cartAfter:after.item_count,badgeBefore,badgeAfter:badge()};
      }finally{
        const after=await cartData();
        for(const item of after.items){
          const quantity=before.items.find(i=>i.key===item.key)?.quantity||0;
          if(quantity===item.quantity)continue;
          await fetch('/cart/change.js',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:item.key,quantity})});
        }
      }
    });
    record({kind:'cart',name,...cart,afterCleanup:await page.evaluate(async()=>(await(await fetch('/cart.js')).json()).item_count)});
  }
  await page.waitForFunction(()=>window.Shopify?.customerPrivacy?.analyticsProcessingAllowed,{timeout:15000});
  await page.evaluate(()=>{
    const privacy=window.Shopify.customerPrivacy;
    let allowed=false;
    privacy.analyticsProcessingAllowed=()=>allowed;
    const consent=()=>document.dispatchEvent(new Event('visitorConsentCollected'));
    consent();
    const tracker=window.__carouselAnalytics;
    tracker.track('click',{blockName:'verify-denied'});
    tracker.flush();
    allowed=true;consent();
    tracker.track('click',{blockName:'verify-allowed'});
    tracker.flush();
  });
  await new Promise(r=>setTimeout(r,500));
  const captured=analytics.filter(Boolean).flatMap(body=>JSON.parse(body).events||[]);
  record({kind:'consent',allowedSent:captured.some(event=>event.blockName==='verify-allowed'),deniedSent:captured.some(event=>event.blockName==='verify-denied')});
}catch(e){record({kind:'verification-error',message:e.message});process.exitCode=1;}
finally{await browser.close();await writeFile(fileURLToPath(new URL('./interactive-repair-verification.json',import.meta.url)),JSON.stringify(results,null,2));}
