// clocks.mjs : edl.mjs -> edl.json {id:[start,len,minute of the day,title,speed]}; the anchors are the app's own zmanim
import fs from 'node:fs'; import {computeZmanim} from '../../../src/time/zmanim.js'; import edl from './edl.mjs';
const Z=computeZmanim({y:2026,m:11,d:2}), o={}; let t=0;
for(const s of edl){ const m=s.t.match(/^([a-zA-Z]+)([+-][\d.]+)?$/); const raw=m?Z[m[1]]+(+m[2]||0):((h)=>Z.sunrise+h*Z.shaahDay)(+s.t.slice(1)); const c=(raw%1440+1440)%1440; const len=Math.round(s.len*24)/24; o[s.id]=[+t.toFixed(4),len,c,s.title||null,s.speed||1]; t+=len; }
o.crash=[29/24+.48]; fs.writeFileSync('edl.json',JSON.stringify(o)); console.log(edl.length,'shots',t.toFixed(3),'s');
