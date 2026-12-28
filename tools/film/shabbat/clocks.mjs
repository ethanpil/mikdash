import fs from 'node:fs'; import {computeZmanim} from '../../../src/time/zmanim.js'; import edl from './edl.mjs';
const Z={'2026-11-06':computeZmanim({y:2026,m:11,d:6}),'2026-11-07':computeZmanim({y:2026,m:11,d:7})}, o={}; let t=0;
for(const s of edl){ const z=Z[s.date], m=s.t.match(/^([a-zA-Z]+)([+-][\d.]+)?$/); const raw=m?z[m[1]]+(+m[2]||0):z.sunrise+(+s.t.slice(1))*z.shaahDay; const len=Math.round(s.len*24)/24; o[s.id]=[+t.toFixed(4),len,(raw+1440)%1440,s.title||null,s.speed||1,s.date]; t+=len; }
fs.writeFileSync('edl.json',JSON.stringify(o)); fs.writeFileSync('z.json',JSON.stringify(Z)); console.log(edl.length,'shots',t.toFixed(3),'s');
