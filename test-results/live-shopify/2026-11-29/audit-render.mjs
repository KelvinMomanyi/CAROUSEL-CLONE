import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {puppeteer} from 'file:///C:/Users/voke/AppData/Local/npm-cache/_npx/15c61037b1978c83/node_modules/chrome-devtools-mcp/out/Default/gen/src/third_party/browser.js';

const dir=path.dirname(fileURLToPath(import.meta.url));
const source=await fs.readFile('app/routes/app._index.jsx','utf8');
const handles=[...source.matchAll(/handle: "([\w-]+)"/g)].map(m=>m[1]);
const base='https://carousel-slider.onrender.com';
const results=[];
const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
try {
  const page=await browser.newPage();
  let response;
  for(let attempt=1;attempt<=4;attempt++) {
    const started=Date.now();
    response=await page.goto(`${base}/preview/carousel_slider`,{waitUntil:'domcontentloaded',timeout:60000});
    const result={kind:'availability',attempt,status:response.status(),title:await page.title(),durationMs:Date.now()-started};
    console.log(JSON.stringify(result));results.push(result);
    if(response.ok())break;
    if(attempt<4)await new Promise(r=>setTimeout(r,15000));
  }
  if(response.ok()) {
    const errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    for(const handle of handles) {
      for(const width of [1440,390]) {
        errors.length=0;
        await page.setViewport({width,height:1000});
        const started=Date.now();
        const r=await page.goto(`${base}/preview/${handle}`,{waitUntil:'networkidle2',timeout:60000});
        const result={kind:'preview',handle,width,status:r.status(),durationMs:Date.now()-started,...await page.evaluate(()=>({
          title:document.title,overflow:document.documentElement.scrollWidth>innerWidth+2,
          roots:[...document.querySelectorAll('[data-carousel-root]')].map(e=>({layout:e.dataset.carouselLayout,width:e.clientWidth,height:e.clientHeight})),
          brokenImages:[...document.images].filter(i=>i.complete&&!i.naturalWidth).map(i=>i.src),
          visibleUnnamedButtons:[...document.querySelectorAll('button')].filter(b=>b.getBoundingClientRect().width&&b.getBoundingClientRect().height&&!b.getAttribute('aria-label')&&!b.getAttribute('aria-labelledby')&&!b.textContent.trim()).length,
        })),errors:[...errors]};
        console.log(JSON.stringify(result));results.push(result);
        await page.screenshot({path:path.join(dir,`render-${handle}-${width}.png`),fullPage:true});
      }
    }
  }
}finally{await browser.close();await fs.writeFile(path.join(dir,'render-audit.json'),JSON.stringify(results,null,2));}
