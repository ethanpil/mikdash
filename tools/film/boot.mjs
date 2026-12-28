// boot.mjs PORT W H [query] : opens the app in the browser at PORT and waits until it is ready
import { createRequire } from 'node:module'; const { chromium } = createRequire(new URL('../../package.json',import.meta.url))('playwright-core');
const [port,w,h,q='']=process.argv.slice(2);
const b=await chromium.connectOverCDP(`http://127.0.0.1:${port}`); const c=b.contexts()[0]; const old=c.pages();
const p=await c.newPage(); for(const x of old) await x.close();
await p.setViewportSize({width:+w,height:+h});
p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,300))}); p.on('pageerror',e=>console.log('PE',e.message));
const t0=Date.now();
await p.goto(`http://127.0.0.1:5199/?shot=1&q=ultra&t=sunrise&at=250,345&date=2026-11-02&${q}`,{timeout:900000,waitUntil:'load'});
await p.waitForFunction(()=>globalThis.__mikdashReady===true,null,{timeout:900000,polling:500});
console.log('ready',(Date.now()-t0)/1000, await p.evaluate(()=>[__mikdash.quality.key,innerWidth,innerHeight,__mikdash.renderer.domElement.width]));
process.exit(0);
