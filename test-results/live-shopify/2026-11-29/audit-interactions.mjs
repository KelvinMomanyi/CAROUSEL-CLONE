import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {puppeteer} from 'file:///C:/Users/voke/AppData/Local/npm-cache/_npx/15c61037b1978c83/node_modules/chrome-devtools-mcp/out/Default/gen/src/third_party/browser.js';
const dir=path.dirname(fileURLToPath(import.meta.url));
const browser=await puppeteer.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const results=[];
try{
  const page=await browser.newPage();
  for(const handle of ['carousel_slider','carousel_modern','carousel_elegance']){
    await page.setViewport({width:390,height:844});
    await page.goto(`https://carousel-slider.onrender.com/preview/${handle}`,{waitUntil:'networkidle2',timeout:60000});
    await new Promise(r=>setTimeout(r,3500));
    const client=await page.createCDPSession();
    const ax=await client.send('Accessibility.getFullAXTree');
    const buttons=ax.nodes.filter(n=>!n.ignored&&n.role?.value==='button').map(n=>({name:n.name?.value||'',backendDOMNodeId:n.backendDOMNodeId}));
    const result={kind:'mobile-accessibility',handle,buttons};results.push(result);console.log(JSON.stringify(result));
    await page.screenshot({path:path.join(dir,`${handle}-mobile-stable.png`),fullPage:true});
    await client.detach();
  }
  await page.setViewport({width:1440,height:1000});
  await page.goto('https://carousel-slider.onrender.com/preview/carousel_elegance',{waitUntil:'networkidle2'});
  const pauseResult=await page.evaluate(async()=>{
    const root=document.querySelector('[data-carousel-root]');
    const next=root.querySelector('.arrows-next');
    const title=()=>root.querySelector('.item.active .title')?.textContent;
    root.dispatchEvent(new MouseEvent('mouseenter'));
    next.focus();
    const before=title();
    root.dispatchEvent(new MouseEvent('mouseleave'));
    await new Promise(r=>setTimeout(r,5500));
    return {kind:'focus-pause',handle:'carousel_elegance',before,after:title(),focusStillInCarousel:root.contains(document.activeElement),focusButton:document.activeElement.getAttribute('aria-label')};
  });results.push(pauseResult);console.log(JSON.stringify(pauseResult));
  await page.goto('https://carousel-slider.onrender.com/preview/product_coverflow',{waitUntil:'networkidle2'});
  const reconnect=await page.evaluate(async()=>{
    const root=document.querySelector('motion-helix-spiral');
    root.hoverPaused=true;
    root.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
    await new Promise(r=>setTimeout(r,1000));
    const before={rotation:root.rotation,aborted:root.controller.signal.aborted};
    const parent=root.parentNode;
    const sibling=root.nextSibling;
    root.remove();parent.insertBefore(root,sibling);
    const reconnected={ready:root.dataset.ready,aborted:root.controller.signal.aborted};
    const rotation=root.rotation;
    root.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
    await new Promise(r=>setTimeout(r,1000));
    return {kind:'element-reconnect',handle:'product_coverflow',before,reconnected,rotationBeforeKey:rotation,rotationAfterKey:root.rotation};
  });results.push(reconnect);console.log(JSON.stringify(reconnect));
}finally{await browser.close();await fs.writeFile(path.join(dir,'interaction-audit.json'),JSON.stringify(results,null,2));}
