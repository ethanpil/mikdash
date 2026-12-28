// scan.mjs DATE FROM TO STEP OUT : runs of every figure's pose → {k,pose,a,b,X,Y,Z,h,prop,prop2}
import fs from 'node:fs'; import {openSim} from '../../src/people/dev/node-sim.mjs';
const [date,a,b,st,out]=process.argv.slice(2); const S=await openSim({date}); const open=new Map(), R=[]; const t0=Date.now(); let n=0;
for(let t=+a;t<+b;t+=+st){ S.at(t); n++; const seen=new Set(); for(const f of S.figures()){ const k=`${f.owner}/${f.pool}#${f.i}`; seen.add(k); const o=open.get(k); if(o&&o.pose===f.pose&&o.prop===(f.prop?.raw||f.prop||null)){o.b=t;o.x1=[+f.X.toFixed(1),+f.Y.toFixed(1),+f.Z.toFixed(1)];continue;} if(o)R.push(o); open.set(k,{k,role:f.role,pose:f.pose,a:t,b:t,x0:[+f.X.toFixed(1),+f.Y.toFixed(1),+f.Z.toFixed(1)],h:Math.round(f.h),prop:f.prop?.raw||f.prop||null,prop2:f.prop2?.raw||f.prop2||null}); }
 for(const [k,o] of open) if(!seen.has(k)){R.push(o);open.delete(k);} }
for(const o of open.values())R.push(o); fs.writeFileSync(out,JSON.stringify(R)); console.log(out,n,'samples',R.length,'runs',((Date.now()-t0)/1000).toFixed(0)+'s'); process.exit(0);
