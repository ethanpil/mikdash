// in the page: the site's plan and flat colours, and the heights of the land (near 2 m, far 20 m)
const c=__mikdash;
const {getTerrain}=await import('/src/world/terrain/height.js');
const {landPlan}=await import('/src/world/terrain/plan.js');
const T=getTerrain(c),P=landPlan(c);
const A=.48,fp=P.fp;
const js=(o)=>new TextEncoder().encode(JSON.stringify(o));
const flat={};for(const k of c.mats.keys){try{const f=c.mats.flatOf(k);flat[k]=f&&(f.toArray?f.toArray():f)}catch{}}
await saveArr('plan.json',js({flat,fp,axisY:P.axisY,kipY:P.kipY,kipEndX:P.kipEndX,plaza:P.plaza,streets:P.streets,burning:P.burning,flats:P.flats,districts:P.districts.map(d=>({id:d.id,rect:d.rect})),keepOut:P.keepOut,terraces:P.terraces}));
// heights (m above the court datum), 2 grids in metres: near 2 m, far 16 m
const grid=async(name,x0,y0,x1,y1,s)=>{const nx=Math.round((x1-x0)/s)+1,ny=Math.round((y1-y0)/s)+1,h=new Float32Array(nx*ny*2);for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const q=T.sample((x0+i*s)/A,(y0+j*s)/A);h[(j*nx+i)*2]=q.h-T.DATUM;h[(j*nx+i)*2+1]=q.g}await saveArr(name,h);return [x0,y0,s,nx,ny]};
const g1=await grid('near.f32',-500,-460,900,700,2),g2=await grid('far.f32',-6000,-5000,5000,6000,20);
await saveArr('grids.json',js({near:g1,far:g2}));
return 'land';
