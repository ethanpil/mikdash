// render.mjs PORT [W H] : takes shots from edl.mjs that nobody has taken and writes their frames (frames/<id>/NNNN.jpg)
import fs from 'node:fs'; import { open } from './lib.mjs';
const [port,W='1920',H='804',only='']=process.argv.slice(2), FPS=24; const edl=(await import(process.cwd()+'/edl.mjs')).default;
const p=await open(port,+W,+H); const pick=only?new Set(only.split(',')):null; const dir='frames';
const order=[...edl].sort((a,b)=>b.len-a.len);
for(const s of order){ if(pick&&!pick.has(s.id))continue; const d=`${dir}/${s.id}`, n=Math.round(s.len*FPS); fs.mkdirSync(d,{recursive:true});
  if(fs.existsSync(`${d}/done`))continue; try{ fs.writeFileSync(`${d}/lock`,String(process.pid),{flag:'wx'}); }catch{continue;}
  const t0=Date.now(); let err=null;
  try{ await p.evaluate((s)=>__film.begin(s),s); await new Promise(r=>setTimeout(r,1500)); await p.evaluate((n)=>{for(let i=0;i<n;i++)__film.draw1();},+(process.env.WARM||3));
    for(let i=0;i<n;i++){ const j=await p.evaluate(async(i)=>{const F=__film; if(i)F.step(1/24,true); return F.grab('image/jpeg',0.97)},i); fs.writeFileSync(`${d}/${String(i).padStart(4,'0')}.jpg`,Buffer.from(j,'base64')); }
    fs.writeFileSync(`${d}/done`,String(n)); }catch(e){err=e.message.slice(0,200);}
  fs.rmSync(`${d}/lock`,{force:true}); console.log(new Date().toISOString().slice(11,19),s.id,n,'frames',((Date.now()-t0)/n/1000).toFixed(2),'s/frame',err||''); if(err)process.exit(1); }
console.log('queue empty'); process.exit(0);
