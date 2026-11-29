import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import {puppeteer} from 'file:///C:/Users/voke/AppData/Local/npm-cache/_npx/15c61037b1978c83/node_modules/chrome-devtools-mcp/out/Default/gen/src/third_party/browser.js';
const dir=path.dirname(fileURLToPath(import.meta.url));
const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
let reconnect;
try{
  const page=await browser.newPage();
  await page.goto('https://carousel-slider.onrender.com/preview/product_coverflow',{waitUntil:'networkidle2'});
  reconnect=await page.evaluate(async()=>{
    const root=document.querySelector('motion-helix-spiral');root.hoverPaused=true;
    const initialRotation=root.rotation;
    root.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
    await new Promise(r=>setTimeout(r,1000));
    const before={initialRotation,rotation:root.rotation,aborted:root.controller.signal.aborted};
    const parent=root.parentNode,sibling=root.nextSibling;root.remove();parent.insertBefore(root,sibling);
    const reconnected={ready:root.dataset.ready,aborted:root.controller.signal.aborted};
    const rotation=root.rotation;root.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
    await new Promise(r=>setTimeout(r,1000));
    return {kind:'element-reconnect',handle:'product_coverflow',before,reconnected,rotationBeforeKey:rotation,rotationAfterKey:root.rotation};
  });console.log(JSON.stringify(reconnect));
}finally{await browser.close();}

const sent=[];
const context={window:{Shopify:{customerPrivacy:{analyticsProcessingAllowed:()=>false}},crypto:{randomUUID:()=> 'audit-local-only'},location:{pathname:'/audit'},setTimeout:()=>1,clearTimeout(){},addEventListener(){},fetch:(url,options)=>{sent.push({url,eventCount:JSON.parse(options.body).events.length});return Promise.resolve({ok:true});}},document:{readyState:'complete',addEventListener(){},querySelectorAll:()=>[]},navigator:{},Blob,WeakSet,JSON};
vm.runInNewContext(await fs.readFile('extensions/carousel-sliders/assets/carousel-analytics.js','utf8'),context);
context.window.__carouselAnalytics.track('impression',{blockName:'audit-local-only'});
context.window.__carouselAnalytics.flush();
const consent={kind:'analytics-consent',environment:'isolated VM; network stubbed',analyticsProcessingAllowed:false,requests:sent};
console.log(JSON.stringify(consent));
await fs.writeFile(path.join(dir,'reconnect-consent-audit.json'),JSON.stringify({reconnect,consent},null,2));
