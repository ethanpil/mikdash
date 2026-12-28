// look.mjs PORT shots.json|- outdir [names] [--at 0.1,0.5,0.9] : stills of shots at given fractions
import fs from 'node:fs'; import { open } from './lib.mjs';
const a=process.argv.slice(2), ai=a.indexOf('--at'), at=(ai>=0?a.splice(ai,2)[1]:'0.1,0.9').split(',').map(Number);
const [port,file,out,names]=a; const shots=(await import(process.cwd()+'/'+file)).default; const pick=names?new Set(names.split(',')):null;
fs.mkdirSync(out,{recursive:true}); const p=await open(port,+(process.env.W||960),+(process.env.H||402));
for(const s of shots){ if(pick&&!pick.has(s.id))continue; const t0=Date.now();
 try{ await p.evaluate((s)=>__film.begin(s),s); let sec=0;
 for(const f of at){ const j=await p.evaluate(async([f])=>{const F=__film; while(F.sec< f*F.len-1e-6) F.step(1/12,false); F.draw1(); F.draw1(); return await F.grab('image/jpeg',0.9)},[f]); fs.writeFileSync(`${out}/${s.id}_${Math.round(f*100)}.jpg`,Buffer.from(j,'base64')); }
 console.log(s.id,((Date.now()-t0)/1000).toFixed(1)); }catch(e){console.log(s.id,'ERR',e.message.slice(0,300));} }
process.exit(0);
