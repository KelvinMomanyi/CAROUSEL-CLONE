import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const dir=path.dirname(fileURLToPath(import.meta.url));
const base='https://cdn.shopify.com/extensions/01a21dee-5aef-7054-a0a6-84d906ed29c3/carousel-slider-51/assets/';
const results=await Promise.all(['slider-main.js','slider-main.css','motion-helix.js','motion-sections.css','carousel-analytics.js'].map(async name=>{
  try{const r=await fetch(base+name,{signal:AbortSignal.timeout(30000)});const t=await r.text();const result={name,status:r.status,url:r.url,type:r.headers.get('content-type'),bytes:Buffer.byteLength(t),prefix:t.slice(0,130),cors:r.headers.get('access-control-allow-origin')};console.log(JSON.stringify(result));return result;}catch(e){const result={name,error:e.message,cause:e.cause?.code};console.log(JSON.stringify(result));return result;}
}));
await fs.writeFile(path.join(dir,'cdn-audit.json'),JSON.stringify(results,null,2));
