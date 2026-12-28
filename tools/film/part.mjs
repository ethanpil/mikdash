// part.mjs PORT shot FROM TO : a stretch of a shot (the frames before it are stepped, not drawn), so that several browsers can share one
import fs from 'node:fs'; import { open } from './lib.mjs'; const [port,id,a,b]=process.argv.slice(2); const s=(await import(process.cwd()+'/edl.mjs')).default.find(x=>x.id===id), p=await open(port,1920,804), d='frames/'+id; fs.mkdirSync(d,{recursive:true});
await p.evaluate(s=>__film.begin(s),s); await new Promise(r=>setTimeout(r,1500)); await p.evaluate(n=>{const F=__film; for(let i=0;i<n;i++)F.step(1/24,false); for(let i=0;i<8;i++)F.draw1();},+a);
for(let i=+a;i<+b;i++){ const j=await p.evaluate(async i=>{const F=__film; if(i)F.step(1/24,true); return F.grab('image/jpeg',0.97)},i-(+a)); fs.writeFileSync(`${d}/${String(i).padStart(4,'0')}.jpg`,Buffer.from(j,'base64')); }
console.log(id,a,b,'ok'); process.exit(0);
