// in the page: every mesh of the built Temple by its material, in metres (x east, y north, z up)
const c=__mikdash;const {landPlan}=await import('/src/world/terrain/plan.js');const P=landPlan(c),A=.48,fp=P.fp;
const keyOf=new Map();for(const k of c.mats.keys||[]){try{keyOf.set(c.mats.get(k),k)}catch{}}
c.scene.updateMatrixWorld(true);
class Buf{constructor(){this.a=new Float32Array(1<<16);this.n=0}need(k){if(this.n+k>this.a.length){const b=new Float32Array(Math.max(this.a.length*2,this.n+k));b.set(this.a);this.a=b}}}
const parts=new Map();
const inR=(x,y,r,p=0)=>x>=r[0]-p&&x<=r[2]+p&&y>=r[1]-p&&y<=r[3]+p;const F=[fp.x0,fp.y0,fp.x1,fp.y1];
const keep=(X,Y)=>(X>P.kipEndX-6&&X<fp.x0+4&&Math.abs(Y-P.kipY)<26)||(X>fp.x1-4&&Math.abs(Y-P.axisY)<14&&X<P.burning.floor[2]+20)||inR(X,Y,F,3);
const mul=(a,b)=>{const r=new Array(16);for(let i=0;i<4;i++)for(let j=0;j<4;j++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+j]*b[i*4+k];r[i*4+j]=s}return r};
const visit=(o,top)=>{if(!o.visible)return;
 if(o.isMesh&&o.geometry?.attributes?.position){const mats=Array.isArray(o.material)?o.material:[o.material];const g=o.geometry,pos=g.attributes.position,uv=g.attributes.uv,idx=g.index?.array,n=idx?idx.length:pos.count;const terr=top==='terrain';
  const ranges=Array.isArray(o.material)?g.groups.map(r=>[r.start,Math.min(n,r.start+r.count),r.materialIndex]):[[g.drawRange.start,Math.min(n,g.drawRange.start+g.drawRange.count),0]];
  for(const [a,b,mi] of ranges){const k=keyOf.get(mats[mi])||mats[mi].name;if(!k||!mats[mi].isMeshStandardMaterial||/olive|grass|terrain/.test(k))continue;const id=(terr?'t_':'')+k;let e=parts.get(id);if(!e)parts.set(id,e=new Buf());
   const cnt=o.isInstancedMesh?o.count:1;
   for(let q=0;q<cnt;q++){let m=o.matrixWorld.elements;if(o.isInstancedMesh)m=mul(m,o.instanceMatrix.array.subarray(q*16,q*16+16));
    e.need((b-a)*5);
    for(let i=a;i+2<b;i+=3){let cx=0,cy=0;const n0=e.n;for(let j=0;j<3;j++){const v=idx?idx[i+j]:i+j,x=pos.getX(v),y=pos.getY(v),z=pos.getZ(v);const X=m[0]*x+m[4]*y+m[8]*z+m[12],Y=m[1]*x+m[5]*y+m[9]*z+m[13],Z=m[2]*x+m[6]*y+m[10]*z+m[14];e.a[e.n++]=X;e.a[e.n++]=-Z;e.a[e.n++]=Y;e.a[e.n++]=uv?uv.getX(v):0;e.a[e.n++]=uv?uv.getY(v):0;cx+=X/3;cy-=Z/3}
     if(terr&&!keep(cx/A,cy/A))e.n=n0}}}}
 for(const q of o.children)visit(q,top)};
const w=c.scene.children.find(o=>o.name==='world');for(const g of w.children)visit(g,g.name);
const man={};let n=0;for(const [k,e] of parts){if(!e.n)continue;man[k]=[n/5,e.n/5];n+=e.n}
const buf=new Float32Array(n);{let a=0;for(const e of parts.values()){if(!e.n)continue;buf.set(e.a.subarray(0,e.n),a);a+=e.n}}
await saveArr('world.f32',buf);await saveArr('parts.json',new TextEncoder().encode(JSON.stringify(man)));
return {tris:n/15,groups:w.children.map(g=>g.name),man}
