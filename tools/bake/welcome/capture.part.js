const c=__mikdash,P=c.people,sys=P.system,A=.48;const SN=await import('/src/photo/snapshot.js');const THREE=await import('/@id/three');
const cam=c.camera;const R=c.renderer||c.engine.renderer;const frames=async n=>{for(let i=0;i<n;i++)await new Promise(q=>requestAnimationFrame(q))};
if(!window.__orig){window.__orig=R.render.bind(R);R.render=(s,k)=>{if(k===cam&&window.__cam)window.__cam();window.__orig(s,k)};
 const up=sys.update.bind(sys);sys.update=(dt)=>{if(window.__cam)window.__cam();for(const a of sys.archs.values())if(!a.__w){a.__w=1;const o=a.batch.bind(a);a.batch=l=>o(window.__lod==null?l:window.__lod)}up(dt)}}
// view from above at centre [X,Y,Z] amot covering w metres
const view=(X,Y,Z,w,lod)=>{window.__lod=lod;const d=2500;window.__cam=()=>{cam.position.set(X*A,Z*A+d,-Y*A+.01);cam.rotation.set(-Math.PI/2,0,0,'YXZ');cam.near=d-400;cam.far=d+400;cam.aspect=1;cam.fov=2*Math.atan(w/2/d)*180/Math.PI;cam.updateProjectionMatrix();cam.updateMatrixWorld()}};
const grab=async(name,tag)=>{const U=SN.surfaceUniforms();const set=SN.collect(c,U);set.items=set.items.filter(i=>/people-(figure|prop)/.test((i.o.material.name||'')));
 const W=2048,H=1024,cap=W*H;const rt=new THREE.WebGLRenderTarget(W,H,{count:2,type:THREE.FloatType,format:THREE.RGBAFormat,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,depthBuffer:false});
 const scene=new THREE.Scene();scene.matrixWorldAutoUpdate=false;const head=[],pos=[],col=[],ind=[];let nv=0,ni=0;const eye=new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld);
 const PB=new Float32Array(cap*4),CB=new Float32Array(cap*4);const auto=R.autoClear;R.autoClear=false;
 for(const {o,mats} of set.items){const g=o.geometry,nV=g.attributes.position.count,cnt=o.isInstancedMesh?o.count:1;if(!cnt)continue;const idx=g.index.array;
  const flat=new THREE.BufferGeometry();flat.attributes=g.attributes;const p=Object.create(o);p.material=mats;p.children=[];p.parent=null;p.visible=true;p.geometry=flat;p.isMesh=false;p.isPoints=true;p.frustumCulled=false;p.layers=new THREE.Layers();
  // (colours by instance: only vertices used)
  for(let f=0;f<cnt;){const k=Math.min(cnt-f,Math.floor(cap/nV));U.phG.value=1;U.phI.value.set([nV,f,0,k]);R.setRenderTarget(rt);R.setClearColor(0,0);R.clear(true,false,false);scene.children[0]=p;window.__orig(scene,cam);
   const rows=Math.ceil(k*nV/W);R.readRenderTargetPixels(rt,0,0,W,rows,PB,undefined,0);R.readRenderTargetPixels(rt,0,0,W,rows,CB,undefined,1);
   for(let q=0;q<k;q++){const b=q*nV*4;let cx=0,cy=0,cz=0,m=0;const po=new Float32Array(nV*3),co=new Uint8Array(nV*4);let bad=0;
    const ok=new Uint8Array(nV);
    for(let v=0;v<nV;v++){const i=b+v*4;ok[v]=PB[i+3]>0?1:0;const x=PB[i]+eye.x,y=PB[i+1]+eye.y,z=PB[i+2]+eye.z;po[v*3]=x;po[v*3+1]=-z;po[v*3+2]=y;for(let h=0;h<3;h++)co[v*4+h]=Math.round(Math.sqrt(Math.min(1,Math.max(0,CB[i+h])))*255);co[v*4+3]=Math.round(CB[i+3]*127)*2;const op=Math.floor((PB[i+3]-1)/64);if(op<32)ok[v]=0;if(ok[v]){cx+=x;cy-=z;cz+=y;m++}else bad++}
    if(!m)continue;const ii=[];for(let t=0;t<idx.length;t+=3){if(ok[idx[t]]&&ok[idx[t+1]]&&ok[idx[t+2]])ii.push(idx[t],idx[t+1],idx[t+2])}
    head.push([/prop/.test(o.material.name)?'p':'f',nv,nV,ni,ii.length,+(cx/m).toFixed(3),+(cy/m).toFixed(3),+(cz/m).toFixed(3)]);pos.push(po);col.push(co);ind.push(Uint32Array.from(ii));nv+=nV;ni+=ii.length}
   f+=k}}
 R.autoClear=auto;R.setRenderTarget(null);U.phG.value=0;
 const cat=(l,T)=>{const n=l.reduce((a,x)=>a+x.length,0),r=new T(n);let a=0;for(const x of l){r.set(x,a);a+=x.length}return r};
 await saveArr(name+'.pos',cat(pos,Float32Array));await saveArr(name+'.col',cat(col,Uint8Array));await saveArr(name+'.idx',cat(ind,Uint32Array));await saveArr(name+'.json',new TextEncoder().encode(JSON.stringify({head,tag})));rt.dispose();set.dispose();
 return {n:head.length,verts:nv,tris:ni/3}};
