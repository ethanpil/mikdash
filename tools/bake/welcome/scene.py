# The welcome picture, step 2: the scene in Blender (python -m pip install bpy numpy; docs/decisions/welcome-picture.md)
import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import time;T0=time.time();log=lambda *a:print('[%5.1f]'%(time.time()-T0),*a,flush=True)
from mats import *;import city as C;from city import *;import layout as Y
W=dict(a.split('=') for a in sys.argv[1:] if '=' in a);w,h,spp=int(W.get('w',800)),int(W.get('h',450)),int(W.get('spp',16));LOW=W.get('low')=='1'
cam=[float(v) for v in W.get('cam','196.8,220.8,44.16,241,-13,42').split(',')]
random.seed(7);np.random.seed(7);rng=np.random.default_rng(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
# ---- the Temple, from the site's own geometry
parts=json.load(open(O+'parts.json'));V=np.fromfile(O+'world.f32',np.float32).reshape(-1,5);WM=world_mats(parts)
KEEPOUT=('water',)
for k,(a,n) in parts.items():
    v=V[a:a+n].copy();
    if k[:2]!='t_' and not k.startswith('gold'): # faces that share a plane shade each other black: each is set out by up to a centimetre
        q=v[:,:3].reshape(-1,3,3);nz=np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]);ln=np.linalg.norm(nz,axis=1,keepdims=True);big=ln[:,0]>.004
        v[:,:3]+=np.repeat(nz/np.maximum(ln,1e-9)*(np.random.default_rng(len(q)).random((len(q),1))*.010*big[:,None]),3,axis=0);v[:,2]+=.012*('marble' in k)-.012*(k=='ashlar_plain')
    me=mesh('w_'+k,v[:,:3],np.arange(n).reshape(-1,3),mats=[WM[k]]);link(bpy.data.objects.new('w_'+k,me))
altar=V[parts['timber_burn_fig'][0]:][:parts['timber_burn_fig'][1],:3];AL=altar.mean(0);ALtop=altar[:,2].max();log('temple',AL,ALtop)
gc=V[parts['gold_plate'][0]:][:parts['gold_plate'][1],:3]
# ---- people as they are at that hour in the site
PM=people_mat();P_,C_,I_,J_=load_cap('scene');tri=[];ok=np.zeros(len(P_),bool)
off=[]
for hd in J_['head']: off.append(I_[hd[3]:hd[3]+hd[4]].astype(np.int64)+hd[1])
tri=np.concatenate(off).reshape(-1,3)
off=None;tri=tri if tri.max()<len(P_) else (_ for _ in ()).throw(SystemExit('index base'))
link(bpy.data.objects.new('actors',mesh('actors',P_,tri,col=C_,mats=[PM],smooth=True)));log('actors',len(J_['head']))
# ---- libraries
LIB={}
def add_lib(k,me): LIB.setdefault(k,[]).append(me)
f=figure_lib(PM)
for me in f['walk']: add_lib({'israelite':'walk','woman':'woman_walk','child':'child_walk','elder':'elder_walk'}[me['role']],me)
for me in f['stand']: add_lib({'israelite':'man_stand','woman':'woman_stand','child':'child','elder':'elder'}[me['role']],me)
for a,b in(('basket','basket'),('jug','jug'),('wood','wood'),('birds','birds'),('dove','dove'),('point','point'),('floor','sit_floor'),('kwalk','kohen_walk'),('kstand','kohen_stand'),('kcarry','kohen_carry'),('kwood','kohen_wood'),('lstand','levi_stand'),('lwalk','levi_walk'),('sing','sing'),('kinnor','sing'),('nevel','sing'),('trumpet','trumpet'),('bow','bow'),('prostrate','prostrate'),('birdfly','birdfly'),('bird','bird')):
    for me in f[a]: add_lib(b if b!='basket' else 'carrybasket',me)
led=['lamb','lamb','ram','goat','ewe','ewe','goat','bull','bull']
for me,k in zip(sorted(f['led'],key=lambda m:int(m.name.split('_')[-1].split('.')[0])),led): add_lib('led_'+('lamb' if k in('lamb','ewe') else k),me)
for t in('awalk','astand','agraze','alie'):
    for me in f[t]: add_lib(me['role'],me)
log('figures',{k:len(v) for k,v in LIB.items()})
FR=[plain('fr%d'%i,c,.45,0,.3,30) for i,c in enumerate([(.62,.05,.05),(.42,.52,.08),(.20,.06,.13),(.86,.62,.08),(.80,.33,.06),(.30,.40,.10)])]
def sphere(r,sub=1): 
    import bmesh;b=bmesh.new();bmesh.ops.create_icosphere(b,subdivisions=sub,radius=r);v=np.array([x.co[:] for x in b.verts]);f=np.array([[x.index for x in q.verts] for q in b.faces]);b.free();return v,f
def merge(name,items,mats,smooth=True):
    co=[];tr=[];mi=[];n=0
    for v,f,m in items: co.append(v);tr.append(f+n);mi+= [m]*len(f);n+=len(v)
    return mesh(name,np.concatenate(co),np.concatenate(tr),mats=mats,matidx=mi,smooth=smooth)
def lathe(prof,n=16):
    v=[];f=[]
    for r,z in prof: v+=[(r*math.cos(2*math.pi*i/n),r*math.sin(2*math.pi*i/n),z) for i in range(n)]
    for j in range(len(prof)-1):
        for i in range(n): a=j*n+i;b=j*n+(i+1)%n;f+=[(a,b,b+n),(a,b+n,a+n)]
    return np.array(v,float),np.array(f)
WK=plain('wicker',(.52,.36,.17),.85,0,.5,60,bump=.5);CL=[plain('clay%d'%i,c,.8,0,.3,12) for i,c in enumerate([(.55,.27,.14),(.62,.36,.2),(.45,.22,.12),(.68,.5,.33)])];CU=plain('cu',(.85,.42,.2),.3,1,.2);SACK=plain('sack',(.62,.52,.36),.95,0,.3,30);BR=plain('bread',(.62,.36,.14),.8,0,.6,14)
bask=lathe([(0,0),(.17,0),(.23,.15),(.24,.16),(.21,.15),(.19,.10),(0,.10)])
for k in range(6):
    its=[(bask[0],bask[1],0)];r=.045 if k!=2 else .032;s=sphere(r,2)
    for i in range(42 if k!=2 else 70): a=rng.random()*6.28;q=math.sqrt(rng.random())*.18;its.append((s[0]*rng.uniform(.85,1.1)+[q*math.cos(a),q*math.sin(a),.13+.09*(1-(q/.18)**2)+rng.random()*.02],s[1],1))
    add_lib('fruit',merge('fruit%d'%k,its,[WK,FR[k]]))
SP=[(.70,.32,.04),(.45,.10,.04),(.62,.50,.20),(.25,.15,.08),(.78,.62,.30),(.35,.38,.14),(.55,.05,.05)]
for i,c in enumerate(SP):
    a=lathe([(0,0),(.18,0),(.23,.2),(.22,.36),(.25,.38),(.21,.37),(.2,.33)]);b=lathe([(.2,.33),(.12,.42),(.04,.5),(0,.52)]);add_lib('sack',merge('sack%d'%i,[(*a,0),(*b,1)],[SACK,plain('spice%d'%i,c,.95,0,.2,40)]))
for i,p in enumerate([[(0,0),(.05,0),(.13,.12),(.15,.25),(.12,.37),(.06,.43),(.06,.5),(.08,.52),(.055,.52),(.05,.42)],[(0,0),(.09,0),(.16,.13),(.165,.24),(.11,.34),(.08,.36),(.1,.4),(.07,.4)],[(0,0),(.03,0),(.1,.18),(.12,.4),(.1,.55),(.05,.62),(.05,.7),(.07,.72),(.045,.72)],[(0,0),(.07,0),(.11,.1),(.1,.24),(.05,.3),(.055,.36),(.04,.36)]]): add_lib('jar',merge('jar%d'%i,[(*lathe(p,20),0)],[CL[i]]))
for i in range(4): add_lib('copper',merge('cu%d'%i,[(*lathe([[(0,0),(.1,0),(.15,.1),(.13,.2),(.16,.22),(.12,.2)],[(0,0),(.05,0),(.09,.14),(.04,.26),(.06,.34),(.03,.33)],[(0,.02),(.18,.05),(.2,.07),(.17,.06),(0,.03)],[(0,0),(.07,0),(.12,.14),(.08,.25),(.09,.3),(.07,.3)]][i],20),0)],[CU]))
add_lib('bread',merge('bread0',[(*lathe([(0,0),(.12,.0),(.135,.02),(.11,.045),(0,.055)],16),0)],[BR]))
for i in range(3): add_lib('basket',merge('bk%d'%i,[(bask[0]*[1,1,[1,.8,1.4][i]],bask[1],0)],[WK]))
ck=[plain('roll%d'%i,c,.9,0,.12,20) for i,c in enumerate(CLOTH)]
rl=lathe([(0,-.36),(.075,-.36),(.08,-.34),(.08,.34),(.075,.36),(0,.36)],12);rv=np.stack([rl[0][:,0],rl[0][:,2],rl[0][:,1]+.08],1)
for i in range(len(CLOTH)): add_lib('roll',merge('roll%d'%i,[(rv,rl[1],0)],[ck[i]]))
dr=sphere(.045,1)
for i,c in enumerate([(.2,.08,.05),(.75,.33,.07),(.42,.08,.06)]): add_lib('dry',merge('dry%d'%i,[(dr[0]*[1,1,.5],dr[1],0)],[plain('dry%d'%i,c,.7,0,.2)]))
add_lib('oven',merge('oven0',[(*lathe([(0,0),(.45,0),(.5,.3),(.42,.65),(.25,.8),(.2,.8),(.25,.6)],18),0)],[plain('ovenclay',(.5,.33,.2),.95,0,.5,5)]))
LEAF=foliage('herb',(.06,.13,.03),(.2,.32,.08),(.75,.06,.12),.10)
def leaves(n,shape,size,seed=0,up=.3):
    """n small folded leaf quads on points of `shape(rng)->(xyz, outward)`"""
    r=np.random.default_rng(seed);p,o=shape(r,n);t=r.normal(size=(n,3));t-=o*(t*o).sum(1,keepdims=True)*.7;t/=np.linalg.norm(t,axis=1,keepdims=True);b=np.cross(o+r.normal(size=(n,3))*.5,t);b/=np.linalg.norm(b,axis=1,keepdims=True)+1e-9
    s=(size*r.uniform(.6,1.3,n))[:,None];v=np.stack([p-t*s,p+b*s*.45,p+t*s,p-b*s*.45],1).reshape(-1,3);f=np.arange(4*n).reshape(-1,4);return v,np.concatenate([f[:,[0,1,2]],f[:,[0,2,3]]])
def blobs(cs):
    cs=np.array(cs,float)
    def g(r,n): k=r.choice(len(cs),n,p=cs[:,3]**2/(cs[:,3]**2).sum());d=r.normal(size=(n,3));d/=np.linalg.norm(d,axis=1,keepdims=True);q=cs[k];rad=q[:,3:4]*r.uniform(.72,1.05,(n,1));return q[:,:3]+d*rad*[1,1,.85],d
    return g
def spindle(h,r0):
    def g(r,n): z=r.beta(1.15,1.5,n);a=r.random(n)*6.28;q=r0*np.power(np.sin(np.pi*np.clip(z*.93+.05,0,1)),.75)*(1-.35*z)*r.uniform(.75,1.05,n);return np.stack([q*np.cos(a),q*np.sin(a),.35+z*h],1),np.stack([np.cos(a)*.6,np.sin(a)*.6,np.full(n,.8)],1)
    return g
BARK=plain('bark',(.22,.16,.11),.95,0,.5,6,bump=.8)
FO={'olive':foliage('olive',(.15,.21,.10),(.46,.54,.33)),'cyp':foliage('cyp',(.03,.08,.025),(.10,.20,.055),trans=.1),'fig':foliage('fig',(.09,.22,.03),(.30,.48,.09)),'almond':foliage('almond',(.75,.42,.48),(.95,.82,.82),(.98,.93,.92),.5),'pom':foliage('pom',(.06,.15,.03),(.2,.33,.07),(.85,.09,.03),.12),'carob':foliage('carob',(.05,.14,.03),(.18,.32,.07)),'vine':foliage('vine',(.12,.25,.03),(.34,.48,.09)),'rose':foliage('rose',(.05,.13,.03),(.16,.28,.06),(.8,.05,.12),.35)}
def trunk(h,r,branches=0,seed=0):
    r_=np.random.default_rng(seed);v,f=lathe([(r*1.5,-.4),(r*1.05,.15),(r*.8,h*.5),(r*.7,h)],9);v=v+np.stack([.12*np.sin(v[:,2]*2.1),.1*np.cos(v[:,2]*1.7),0*v[:,2]],1);return v,f
def tree(kind,mat,cs,n,leaf,th,tr,seed): add_lib(kind,merge(kind+str(seed),[(*trunk(th,tr,0,seed),0),(*leaves(n,blobs(cs) if not callable(cs) else cs,leaf,seed),1)],[BARK,mat],smooth=False))
def crown(r,n,R0,z0,zr,sz): return [(*(r.normal(size=2)*R0*.55),z0+r.uniform(-.5,.7)*zr,sz*r.uniform(.6,1.1)) for _ in range(n)]
q=.45 if LOW else 1
for s in range(4):
    r=np.random.default_rng(100+s);tree('olive',FO['olive'],crown(r,9,1.9,3.0,1.0,1.15),int(9000*q),.13,2.0,.26,s);tree('carob',FO['carob'],crown(r,10,2.2,3.4,1.2,1.4),int(9000*q),.17,1.8,.25,s);tree('fig',FO['fig'],crown(r,8,1.8,2.4,.8,1.1),int(4500*q),.22,1.3,.16,s);tree('almond',FO['almond'],crown(r,9,1.5,2.9,.8,.85),int(8000*q),.10,1.6,.13,s);tree('pom',FO['pom'],crown(r,6,1.0,1.9,.6,.75),int(5000*q),.10,.9,.09,s)
    tree('cyp',FO['cyp'],spindle(r.uniform(8,11),r.uniform(.8,1.15)),int(12000*q),.15,1.2,.14,s);add_lib('vine',merge('vine%d'%s,[(*leaves(int(700*q),blobs([(x,0,.55+.1*math.sin(x*5),.36) for x in np.linspace(-1.2,1.2,7)]),.12,s),0)],[FO['vine']],False))
    add_lib('bush',merge('bush%d'%s,[(*leaves(int(1100*q),blobs(crown(r,5,.55,.4,.3,.42)),.09,s),0)],[FO['carob' if s%2 else 'pom']],False));add_lib('rose',merge('rose%d'%s,[(*leaves(int(1300*q),blobs(crown(r,5,.45,.6,.35,.38)),.075,s),0)],[FO['rose']],False))
    pot=lathe([(0,0),(.12,0),(.17,.24),(.19,.25),(.15,.24),(0,.22)]);add_lib('pot',merge('pot%d'%s,[(*pot,0),(*leaves(260,blobs([(0,0,.38,.2),(.08,.05,.45,.14)]),.055,s),1)],[CL[s],FO['rose'] if s%2 else LEAF],False))
log('library')
# ---- scatter by geometry nodes: one point cloud a kind
def scatter(kind,pts):
    """pts: x y z rot scale index"""
    if not len(pts) or kind not in LIB: 
        if len(pts): print('no lib',kind)
        return 0
    A_=np.array(pts,np.float32);A_=A_[seen(A_,60,12)];ms=LIB[kind];col=bpy.data.collections.new('L_'+kind)
    for i,me in enumerate(ms): col.objects.link(bpy.data.objects.new('%s_%03d'%(kind,i),me))
    me=bpy.data.meshes.new('P_'+kind);me.vertices.add(len(A_));me.vertices.foreach_set('co',A_[:,:3].ravel())
    for n,v,t in(('rz',A_[:,3],'FLOAT'),('sc',A_[:,4],'FLOAT'),('ix',(A_[:,5].astype(int)%len(ms)).astype(np.int32),'INT'),('rnd',np.random.random(len(A_)).astype(np.float32),'FLOAT')): me.attributes.new(n,t,'POINT').data.foreach_set('value',v)
    o=link(bpy.data.objects.new('S_'+kind,me));g=bpy.data.node_groups.new('g_'+kind,'GeometryNodeTree');g.interface.new_socket('Geometry',in_out='INPUT',socket_type='NodeSocketGeometry');g.interface.new_socket('Geometry',in_out='OUTPUT',socket_type='NodeSocketGeometry')
    I=g.nodes.new('NodeGroupInput');Q=g.nodes.new('NodeGroupOutput');s=g.nodes.new('GeometryNodeInstanceOnPoints');c=g.nodes.new('GeometryNodeCollectionInfo');c.inputs['Collection'].default_value=col;c.inputs['Separate Children'].default_value=True;c.inputs['Reset Children'].default_value=True
    def at(n,t): a=g.nodes.new('GeometryNodeInputNamedAttribute');a.data_type=t;a.inputs[0].default_value=n;return next(x for x in a.outputs if x.enabled)
    e=g.nodes.new('ShaderNodeCombineXYZ');L=g.links.new;L(I.outputs[0],s.inputs['Points']);L(c.outputs[0],s.inputs['Instance']);s.inputs['Pick Instance'].default_value=True;L(at('ix','INT'),s.inputs['Instance Index']);L(at('rz','FLOAT'),e.inputs[2]);L(e.outputs[0],s.inputs['Rotation']);L(at('sc','FLOAT'),s.inputs['Scale']);L(s.outputs[0],Q.inputs[0])
    m=o.modifiers.new('s','NODES');m.node_group=g;return len(A_)
# ---- crowds of the Temple
from mathutils.bvhtree import BVHTree
from mathutils import Vector
tv=V[:,:3].reshape(-1,3,3);cm=tv.mean(1);pick=(cm[:,0]>-3)&(cm[:,0]<243)&(cm[:,1]>-3)&(cm[:,1]<243)&(tv[:,:,2].max(1)<30);tv=tv[pick].reshape(-1,3)
bvh=BVHTree.FromPolygons(tv.tolist(),np.arange(len(tv)).reshape(-1,3).tolist());del tv
# where the site's own people already stand
taken_={(int(p[0]//.8),int(p[1]//.8)) for p in P_[::40]}
def drop(x,y,lo,hi):
    if (int(x//.8),int(y//.8)) in taken_: return None
    r_=None
    for a,b in((0,0),(.28,0),(-.28,0),(0,.28),(0,-.28)):
        h_,n_,i_,d_=bvh.ray_cast(Vector((x+a,y+b,29)),Vector((0,0,-1)))
        if h_ is None or not lo-.02<=h_.z<=hi+.02: return None
        if (a,b)==(0,0): r_=h_.z
    return r_
k0=len(INST);Y.temple_crowds(drop);log('courts',len(INST)-k0);del bvh
if Y.ROSE: # the rose garden (Bava Kamma 82b)
    for a in range(13):
        for b in range(11):
            x,y=lerpq(Y.ROSE,(a+.5)/13,(b+.5)/11)
            if a not in(6,) and b not in(5,): inst('rose',x,y,None,R.random()*6,R.uniform(.9,1.4))
    for _ in range(5): x,y=lerpq(Y.ROSE,R.choice([.5,R.random()]),.5);inst(R.choice(['woman_stand','elder','child']),x,y,None,R.random()*6)
PE={'walk','woman_walk','child_walk','elder_walk','man_stand','woman_stand','child','elder','basket_','jug','wood','birds','dove','point','sit_floor','led_lamb','led_goat','led_ram','led_bull','lamb','ewe','goat','she_goat','ram','bull'}
by={}
for k,x,y,z,rot,s,e in INST:
    lib='carrybasket' if k=='basket' and e is None else k
    fig=lib in PE or lib=='carrybasket';r0=rot-math.pi/2 if fig else rot   # figures face north; angles are from east
    by.setdefault(lib,[]).append((x,y,(hz(x,y)+.09) if z is None else z+(.02 if fig else 0),r0,s*(R.uniform(.94,1.05) if fig else 1),e if e is not None else R.randrange(999)))
# ---- the city's masonry
CM=[stone('ashlar',(.80,.70,.54),.62,.33,.012,.14,tint=True),stone('rubble',(.66,.57,.43),.36,.2,.02,.24,tint=True,dirt=.5),plain('plaster',(.90,.85,.75),.9,0,.3,1.1,True,.25),plain('earth',(.66,.50,.34),.95,0,.35,1.5,True,.4),plain('roofm',(.70,.60,.46),.95,0,.4,.9,True,.4),wood(),plain('dark',(.02,.016,.012),.9),cloth(),stone('pave',(.70,.61,.47),.75,.5,.014,.16,tint=True,dirt=.45),CL[0],plain('ropem',(.5,.4,.26),.9),plain('stonem',(.82,.74,.60),.85,0,.25,3,True,.3),plain('goodsm',(.6,.4,.2)),plain('reed',(.60,.48,.26),.9,0,.6,25,bump=.6),plain('inside',(.30,.24,.17),.95)]
import gc
def seen(c,near=45,pad=6):
    hd_=math.radians(cam[3]);dx=c[:,0]-cam[0];dy=c[:,1]-cam[1];f=dx*math.sin(hd_)+dy*math.cos(hd_);q_=np.abs(dx*math.cos(hd_)-dy*math.sin(hd_));return (np.hypot(dx,dy)<near)|((f>0)&(q_<f*math.tan(math.radians(float(W.get('hf',40))))+pad))
co=np.array(SK.v,np.float32).reshape(-1,4,3);m_=co.mean(1);h_=np.degrees(np.arctan2(m_[:,0]-cam[0],m_[:,1]-cam[1]))%360;k_=seen(m_)&~((m_[:,0]<-10)&(h_>235.2)&(h_<250.5));log('kept',k_.mean());co=co[k_].reshape(-1,3);uv=np.array(SK.uv,np.float32).reshape(-1,4,2)[k_].reshape(-1,2);tt=np.array(SK.t,np.float32)[k_];SK.m=list(np.array(SK.m)[k_]);SK.v=SK.uv=SK.t=None;gc.collect();n=len(SK.m);col=np.ones((n,4,4),np.float32);col[:,:,:3]=tt[:,None,:];link(bpy.data.objects.new('city',mesh('city',co,np.arange(4*n).reshape(-1,4),uv=uv,col=col.reshape(-1,4),mats=CM,matidx=SK.m)));log('city quads',n)
for k in('dry','jar','bread','pot','roll','fruit','basket','sack','copper'):
    if k in by: by[k]=[p for i,p in enumerate(by[k]) if math.dist(p[:2],cam[:2])<430 or i%3==0]
by.pop('dry',None)
print({k:scatter(k,v) for k,v in by.items()});log('crowds')
# ---- the land
def sm(a,b,x): t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
xs=x0+np.arange(NX)*S;ys=y0+np.arange(NY)*S
def fbm(x,y,s,o=5,seed=1):
    r=np.random.default_rng(seed);v=0;a=1;t=0
    for i in range(o):
        g=r.random((64,64));u=(x/s*2**i+r.random()*64)%64;w_=(y/s*2**i+r.random()*64)%64;i0=u.astype(int);j0=w_.astype(int);fu=u-i0;fv=w_-j0;fu=fu*fu*(3-2*fu);fv=fv*fv*(3-2*fv);i1=(i0+1)%64;j1=(j0+1)%64;v=v+a*((g[j0,i0]*(1-fu)+g[j0,i1]*fu)*(1-fv)+(g[j1,i0]*(1-fu)+g[j1,i1]*fu)*fv);t+=a;a*=.5
    return v/t
RC=[(-670,-430,-38,345),(-70,-335,255,-34),(0,296,222,650)]
def incity(X,Y_,pad=0):
    m=np.zeros(np.shape(X),np.float32)
    for a,b,c,d in RC: e=14;m=np.maximum(m,np.clip(np.minimum(np.minimum(X-a,c-X),np.minimum(Y_-b,d-Y_))/e+1-pad/e,0,1))
    return m
def terr(Z,X,Y_): # real benches on the open slopes
    st=2.6;zz=Z+2.2*(fbm(X,Y_,33,4,5)-.5)*2;f=zz/st;fl=np.floor(f);fr=f-fl;b=fl+sm(.72,1,fr)*1.0+fr*.0;return Z+(b*st-f*st)*.8
def land(name,xs,ys,Z,hole=None,bench=False):
    X,Y_=np.meshgrid(xs,ys);c=incity(X,Y_);
    if bench: g=np.gradient(Z,ys,xs);sl=np.hypot(*g);k=(1-c)*sm(.06,.14,sl)*(~((X>-12)&(X<252)&(Y_>-40)&(Y_<252)));Z=Z*(1-k)+terr(Z,X,Y_)*k
    ny,nx=Z.shape;co=np.stack([X,Y_,Z],-1).reshape(-1,3);i=np.arange(nx*ny).reshape(ny,nx);f=np.stack([i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]],-1)
    if hole is not None: f=f[~hole[:-1,:-1]]
    col=np.zeros((nx*ny,4),np.float32);col[:,0]=c.ravel();col[:,1]=1 if bench else .7;link(bpy.data.objects.new(name,mesh(name,co,f.reshape(-1,4),col=col,mats=[GM],smooth=True)));return Z
GM=ground();Hn=H.copy();X,Y_=np.meshgrid(xs,ys);ins=(X>fp[0]+1)&(X<fp[2]-1)&(Y_>fp[1]+1)&(Y_<fp[3]-1);Hn[ins]=np.minimum(Hn[ins],-3)
pz=(X>PZ[0]-1)&(X<PZ[2]+1)&(Y_>PZ[1]-1)&(Y_<PZ[3]+2);Hn[pz]=PZz-.4
SK2=C.Sink()
for a in np.arange(PZ[0],PZ[2]-1,4.0):
    for b in np.arange(PZ[1],PZ[3]+.4,3.8): SK2.quad((a,b,PZz+.01),(a+4.0,b,PZz+.01),(a+4.0,b+3.8,PZz+.01),(a,b+3.8,PZz+.01),'pave',(1.05,1.03,.98),((a,b),(a+4.0,b),(a+4.0,b+3.8),(a,b+3.8)))
for a,b in(((PZ[0],PZ[1]),(PZ[2],PZ[1])),((PZ[2],PZ[1]),(PZ[2],PZ[3])),((PZ[0],PZ[3]),(PZ[0],PZ[1]))): SK2.quad((*a,PZz-8),(*b,PZz-8),(*b,PZz),(*a,PZz),'ashlar')
link(bpy.data.objects.new('plaza',mesh('plaza',np.array(SK2.v,np.float32).reshape(-1,3),np.arange(4*len(SK2.m)).reshape(-1,4),uv=np.array(SK2.uv,np.float32).reshape(-1,2),col=np.ones((4*len(SK2.m),4)),mats=CM,matidx=SK2.m)))
Hn=land('near',xs,ys,Hn,bench=True)
fx0,fy0,fs,fnx,fny=G['far'];F=np.fromfile(O+'far.f32',np.float32).reshape(fny,fnx,2)[:,:,0].astype(float);fxs=fx0+np.arange(fnx)*fs;fys=fy0+np.arange(fny)*fs;FX,FY=np.meshgrid(fxs,fys);r=np.hypot(FX-120,FY-120)
# "Jerusalem, hills enfold it" (Tehillim 125:2): the ranges to the west and north stand up behind the city
rise=sm(900,3600,r)*(60+210*np.abs(fbm(FX,FY,1500,5,3)-.5)*2+90*fbm(FX,FY,3000,3,9))*sm(-.55,.35,(-(FX-120)+.75*(FY-120))/np.maximum(r,1));F2=F+rise
hole=(FX>x0+20)&(FX<x0+(NX-1)*S-40)&(FY>y0+20)&(FY<y0+(NY-1)*S-40);F3=F2.copy();ed=(FX>x0-60)&(FX<x0+(NX-1)*S+60)&(FY>y0-60)&(FY<y0+(NY-1)*S+60);F3[ed]-=1.5;land('far',fxs,fys,F3,hole=hole);log('land')
def zat(x,y):
    x=np.asarray(x);y=np.asarray(y);n=(x>x0+4)&(x<x0+(NX-1)*S-4)&(y>y0+4)&(y<y0+(NY-1)*S-4)
    def bil(Z,a,b,s): i=np.clip((x-a)/s,0,Z.shape[1]-1.01);j=np.clip((y-b)/s,0,Z.shape[0]-1.01);p=i.astype(int);q_=j.astype(int);u=i-p;v=j-q_;return (Z[q_,p]*(1-u)+Z[q_,p+1]*u)*(1-v)+(Z[q_+1,p]*(1-u)+Z[q_+1,p+1]*u)*v
    return np.where(n,bil(Hn,x0,y0,S),bil(F3,fx0,fy0,fs))
# ---- trees: only outside the city, the Mount and its approaches (Bava Kamma 82b)
hd=math.radians(cam[3]);cx,cy=cam[0],cam[1]
def cand(n,r0,r1,half=40):
    a=hd+np.radians(rng.uniform(-half,half,n));q=np.sqrt(rng.uniform(r0*r0,r1*r1,n));x=cx+np.sin(a)*q;y=cy+np.cos(a)*q
    ok=(incity(x,y,-10)<.05)&~((x>-26)&(x<268)&(y>-46)&(y<268))&~((np.abs(y-P['axisY']*A)<12)&(x>240));return x[ok],y[ok]
def plant(n,r0,r1,dens=1,big=1.0,half=40):
    x,y=cand(n,r0,r1,half);g=fbm(x,y,150,4,21);k2=fbm(x,y,70,3,22);keep=g+rng.normal(0,.05,len(x))>.5-.12*dens;x,y,g,k2=x[keep],y[keep],g[keep],k2[keep];z=zat(x,y);kd=np.floor(fbm(x,y,60,3,31)*40).astype(int)
    T={};names=['olive','olive','olive','carob','fig','almond','olive','pom','olive','cyp','carob','olive']
    for i in range(len(x)):
        k=names[kd[i]%len(names)] if rng.random()<.8 else names[rng.integers(len(names))];T.setdefault(k,[]).append((x[i],y[i],z[i]-.1,rng.random()*6.28,big*rng.uniform(.75,1.35)*(1.0 if k!='cyp' else rng.uniform(.8,1.25)),rng.integers(99)))
    return T
TT={}
for a in((17000,420,1100,.8,1.05,37),(52000,1100,2600,.75,1.15,37),(80000,2600,5600,.8,1.8,36)):
    for k,v in plant(*a).items(): TT.setdefault(k,[]).extend(v)
# vineyards in rows on some benches; bushes, flowers and grass near the eye
x,y=cand(60000,60,900,44);g=fbm(x,y,120,3,41);m=g>.60;x=np.round(x[m]/2.6)*2.6;y=np.round(y[m]/3.4)*3.4;u=np.unique(np.stack([x,y],1),axis=0);TT['vine']=[(a,b,c-.05,rng.normal(0,.06),rng.uniform(.9,1.2),rng.integers(9)) for (a,b),c in zip(u,zat(u[:,0],u[:,1]))]
x,y=cand(5200,15,520,48);TT['bush']=[(a,b,c,rng.random()*6,rng.uniform(.7,1.8),rng.integers(9)) for a,b,c in zip(x,y,zat(x,y))]
x,y=cand(26000,8,170,60);z=zat(x,y);k=rng.random(len(x));TT['tuft']=[(a,b,c,r_*50,rng.uniform(.8,1.7),rng.integers(99)) for a,b,c,r_ in zip(x,y,z,k) if r_<.72];TT['flower']=[(a,b,c,r_*50,rng.uniform(.8,1.6),rng.integers(99)) for a,b,c,r_ in zip(x,y,z,k) if r_>=.72]
print({k:scatter(k,v) for k,v in TT.items()})
log('plants')
# doves over the courts
scatter('birdfly',[(rng.uniform(60,240),rng.uniform(-60,160),rng.uniform(24,46),rng.random()*6,1.15,rng.integers(9)) for _ in range(46)])
# ---- the altar: flames and the straight column of smoke (Avot 5:5)
SMH=150;v,f_=lathe([(2.0+5.4*(t**1.05),ALtop+t*SMH) for t in np.linspace(0,1,24)],20);v[:,:2]+=AL[:2]
s=bpy.data.materials.new('smoke');s.use_nodes=True;nt=s.node_tree;nt.nodes.remove(nt.nodes['Principled BSDF']);vol=nt.nodes.new('ShaderNodeVolumePrincipled');vol.inputs['Color'].default_value=(.86,.87,.9,1);nt.links.new(vol.outputs[0],nt.nodes['Material Output'].inputs['Volume'])
ge=nt.nodes.new('ShaderNodeNewGeometry');mp=nt.nodes.new('ShaderNodeMapping');mp.inputs['Scale'].default_value=(.55,.55,.26);no=nt.nodes.new('ShaderNodeTexNoise');no.inputs['Detail'].default_value=5;no.inputs['Scale'].default_value=1;no.inputs['Distortion'].default_value=.8;nt.links.new(ge.outputs['Position'],mp.inputs[0]);nt.links.new(mp.outputs[0],no.inputs['Vector'])
sp=nt.nodes.new('ShaderNodeSeparateXYZ');nt.links.new(ge.outputs['Position'],sp.inputs[0])
def M(op,a,b): 
    x=nt.nodes.new('ShaderNodeMath');x.operation=op
    for i,q_ in enumerate((a,b)):
        if hasattr(q_,'is_output'): nt.links.new(q_,x.inputs[i])
        else: x.inputs[i].default_value=q_
    return x.outputs[0]
hgt=M('DIVIDE',M('SUBTRACT',sp.outputs[2],float(ALtop)),SMH);rad=M('POWER',M('ADD',M('POWER',M('SUBTRACT',sp.outputs[0],float(AL[0])),2),M('POWER',M('SUBTRACT',sp.outputs[1],float(AL[1])),2)),.5);rn=M('DIVIDE',rad,M('ADD',1.7,M('MULTIPLY',M('MAXIMUM',hgt,0),4.6)))
den=M('MULTIPLY',M('MINIMUM',M('MAXIMUM',M('SUBTRACT',no.outputs['Fac'],M('ADD',.27,M('MULTIPLY',M('MULTIPLY',rn,rn),.33))),0),.14),M('MULTIPLY',M('SUBTRACT',1.02,hgt),M('DIVIDE',11.0,M('ADD',1,M('MULTIPLY',hgt,3)))));nt.links.new(den,vol.inputs['Density'])
so_=link(bpy.data.objects.new('smoke',merge('smoke',[(v,f_,0)],[s])));so_.visible_shadow=False
fx=bpy.data.materials.new('fire');fx.use_nodes=True;nt=fx.node_tree;nt.nodes.remove(nt.nodes['Principled BSDF']);vol=nt.nodes.new('ShaderNodeVolumePrincipled');nt.links.new(vol.outputs[0],nt.nodes['Material Output'].inputs['Volume']);vol.inputs['Density'].default_value=.0
ge=nt.nodes.new('ShaderNodeNewGeometry');mp=nt.nodes.new('ShaderNodeMapping');mp.inputs['Scale'].default_value=(1.15,1.15,.42);no=nt.nodes.new('ShaderNodeTexNoise');no.inputs['Detail'].default_value=3;no.inputs['Scale'].default_value=1;no.inputs['Distortion'].default_value=1.4;sp=nt.nodes.new('ShaderNodeSeparateXYZ');L_=nt.links.new;L_(ge.outputs['Position'],mp.inputs[0]);L_(mp.outputs[0],no.inputs['Vector']);L_(ge.outputs['Position'],sp.inputs[0])
FH=3.5;hh=M('DIVIDE',M('SUBTRACT',sp.outputs[2],float(ALtop)-.4),FH);rr=M('POWER',M('ADD',M('POWER',M('DIVIDE',M('SUBTRACT',sp.outputs[0],float(AL[0])),2.7),2),M('POWER',M('DIVIDE',M('SUBTRACT',sp.outputs[1],float(AL[1])),2.7),2)),.5)
e_=M('MAXIMUM',M('SUBTRACT',no.outputs['Fac'],M('ADD',.40,M('ADD',M('MULTIPLY',hh,.27),M('MULTIPLY',M('MULTIPLY',rr,rr),.13)))),0);rp=nt.nodes.new('ShaderNodeValToRGB');cr=rp.color_ramp.elements;cr[0].position=0;cr[0].color=(1,.10,.01,1);cr[1].position=.16;cr[1].color=(1,.52,.14,1);L_(e_,rp.inputs[0]);L_(rp.outputs[0],vol.inputs['Emission Color']);L_(M('MULTIPLY',e_,float(W.get('fire',55))),vol.inputs['Emission Strength'])
bpy.ops.mesh.primitive_cube_add(size=1,location=(AL[0],AL[1],ALtop-.4+FH/2));fo=bpy.context.object;fo.scale=(7.4,7.4,FH);fo.name='fire';fo.data.materials.append(fx);fl_=bpy.data.lights.new('fl','POINT');fl_.energy=2500;fl_.color=(1,.45,.12);fl_.shadow_soft_size=1.5;link(bpy.data.objects.new('fl',fl_)).location=(AL[0],AL[1],ALtop+1.8)
# ---- light, eye, picture
from skysun import sky
az,alt=sky(float(W.get('az',110)),float(W.get('env',1)))
bpy.context.scene.cycles.device='CPU';bpy.ops.wm.save_as_mainfile(filepath=D+'/'+W.get('save','scene')+'.blend',compress=False);log('saved')
