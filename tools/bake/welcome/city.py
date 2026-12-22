# the city of the welcome picture: streets, houses, shops, courts, roofs and what is on them (metres, x east, y north)
import numpy as np,json,math,random
from common import O,A
P=json.load(open(O+'plan.json'));G=json.load(open(O+'grids.json'))
x0,y0,S,NX,NY=G['near'];H=np.fromfile(O+'near.f32',np.float32).reshape(NY,NX,2)[:,:,0].astype(np.float64)
H[:]=H
R=random.Random(5786)
def hz(x,y):
    i=min(max((x-x0)/S,0),NX-1.001);j=min(max((y-y0)/S,0),NY-1.001);a=int(i);b=int(j);u=i-a;v=j-b
    return (H[b,a]*(1-u)+H[b,a+1]*u)*(1-v)+(H[b+1,a]*(1-u)+H[b+1,a+1]*u)*v
fp=[P['fp'][k]*A for k in('x0','y0','x1','y1')];PZ=[P['plaza'][k]*A for k in('x0','y0','x1','y1')];PZz=P['flats'][0]['z']*A
kipY=P['kipY']*A;kipE=P['kipEndX']*A
# ---- geometry sink: quads by material, uv in metres, tint per face
MATS=['ashlar','rubble','plaster','earth','roof','wood','dark','cloth','pave','clay','rope','stone','goods','reed','inside']
class Sink:
    def __init__(s): s.v=[];s.uv=[];s.m=[];s.t=[]
    def quad(s,a,b,c,d,mat,tint=(1,1,1),uv=None):
        s.v.append((a,b,c,d));s.m.append(MATS.index(mat));s.t.append(tint)
        if uv is None:
            L=math.dist(a,b);W=math.dist(b,c);uv=((0,0),(L,0),(L,W),(0,W))
        s.uv.append(uv)
    def box(s,c,u,w,h,mat,tint=(1,1,1)): # c base centre, u half vector (x,y) along length, w half width, h height
        n=math.hypot(*u) or 1;px,py=-u[1]/n*w,u[0]/n*w;x,y,z=c
        q=[(x-u[0]-px,y-u[1]-py),(x+u[0]-px,y+u[1]-py),(x+u[0]+px,y+u[1]+py),(x-u[0]+px,y-u[1]+py)]
        s.prism(q,z,z+h,mat,tint)
    def prism(s,q,z0,z1,mat,tint=(1,1,1),top=True):
        for i in range(4):
            a,b=q[i],q[(i+1)%4];s.quad((*a,z0),(*b,z0),(*b,z1),(*a,z1),mat,tint)
        if top: s.quad(*[(*p,z1) for p in q],mat,tint)
SK=Sink();INST=[] # (kind,x,y,z,rot,scale,extra)
def inst(k,x,y,z,r=0,s=1,e=None): INST.append((k,x,y,z,r,s,e))
CLOTH=[(.72,.07,.05),(.07,.16,.52),(.92,.62,.10),(.93,.89,.80),(.93,.89,.80),(.55,.30,.13),(.12,.40,.20),(.88,.40,.16),(.22,.42,.66),(.75,.70,.60),(.70,.20,.25)]
def ccw(q):
    a=sum(q[i][0]*q[(i+1)%len(q)][1]-q[(i+1)%len(q)][0]*q[i][1] for i in range(len(q)));return q if a>0 else q[::-1]
def wall(a,b,z0,z1,mat,tint,ops=(),uz=0):
    """outer face seen from the right of a->b (ccw footprint); ops: (s0,s1,h0,h1,kind)"""
    L=math.dist(a,b);tx,ty=(b[0]-a[0])/L,(b[1]-a[1])/L;nx,ny=ty,-tx
    pt=lambda s,z,d=0:(a[0]+tx*s-nx*d,a[1]+ty*s-ny*d,z)
    ss=sorted({0,L,*[o[0] for o in ops],*[o[1] for o in ops]});uo=R.random()*7
    for i in range(len(ss)-1):
        s0,s1=ss[i],ss[i+1]
        if s1-s0<1e-3: continue
        sm=(s0+s1)/2;hs=sorted([(o[2],o[3]) for o in ops if o[0]<=sm<=o[1]]);z=z0
        for h0,h1 in hs+[(z1,None)]:
            if h0>z+1e-3: SK.quad(pt(s0,z),pt(s1,z),pt(s1,h0),pt(s0,h0),mat,tint,((s0+uo,z-uz),(s1+uo,z-uz),(s1+uo,h0-uz),(s0+uo,h0-uz)))
            if h1 is not None: z=h1
    for s0,s1,h0,h1,k in ops:
        d=.28 if k in('win','shut') else .35 if k in('door',) else 3.2
        rm='stone' if k!='shop' else mat;rt=tuple(min(1.1,t*1.05) for t in tint)
        SK.quad(pt(s0,h0),pt(s0,h0,d),pt(s0,h1,d),pt(s0,h1),rm,rt);SK.quad(pt(s1,h0,d),pt(s1,h0),pt(s1,h1),pt(s1,h1,d),rm,rt)
        SK.quad(pt(s0,h1,d),pt(s1,h1,d),pt(s1,h1),pt(s0,h1),rm,rt);SK.quad(pt(s0,h0),pt(s1,h0),pt(s1,h0,d),pt(s0,h0,d),'stone',rt)
        back={'win':'dark','shut':'dark','door':'wood','shop':'inside'}[k];SK.quad(pt(s0,h0,d),pt(s1,h0,d),pt(s1,h1,d),pt(s0,h1,d),back,(1,1,1) if back!='wood' else R.choice([(1.3,1,.8),(.8,1.3,.8),(.6,1.2,1.9),(1.8,.7,.5),(1.2,1.1,1)]))
        # dressed surround, flush with the wall (nothing stands out over the way)
        f=.16;fr=lambda u0,u1,w0,w1:SK.quad(pt(u0,w0,-.02),pt(u1,w0,-.02),pt(u1,w1,-.02),pt(u0,w1,-.02),'stone',(1.02,1,.96))
        fr(s0-f,s0,h0,h1+f);fr(s1,s1+f,h0,h1+f);fr(s0,s1,h1,h1+f)
        if k in('win','shut'):
            n=max(2,int((s1-s0)/.16))
            if k=='win':
                for i in range(1,n): u=s0+(s1-s0)*i/n;SK.quad(pt(u-.02,h0,.1),pt(u+.02,h0,.1),pt(u+.02,h1,.1),pt(u-.02,h1,.1),'wood',(.9,.8,.7))
                for i in range(1,4): w=h0+(h1-h0)*i/4;SK.quad(pt(s0,w-.02,.09),pt(s1,w-.02,.09),pt(s1,w+.02,.09),pt(s0,w+.02,.09),'wood',(.9,.8,.7))
            r=R.random()
            if r<.55 and h0>z0+2.6: # clothes or a rug hung from the sill, flat on the wall
                n=R.randint(1,3);w=(s1-s0+.3)/n
                for q in range(n):
                    u=s0-.15+w*q;dr=R.uniform(.5,1.15);c=R.choice(CLOTH);SK.quad(pt(u+.03,h0-dr,-.05),pt(u+w-.03,h0-dr*R.uniform(.85,1),-.05),pt(u+w-.03,h0+.03,-.05),pt(u+.03,h0+.03,-.05),'cloth',c)
            elif r<.66 and h0>z0+2.6: x,y,z=pt((s0+s1)/2,h0,.12);inst('pot',x,y,z,R.random()*6,.75)
    return pt
def outward(a,b): L=math.dist(a,b);return ((b[1]-a[1])/L,-(b[0]-a[0])/L)
def shop_goods(pt,s0,s1,z,kind,ang):
    """wares inside the opening and on a bench against the wall"""
    w=s1-s0
    if kind=='fruit':
        n=int(w/.52)
        for r in range(3):
            for i in range(n): x,y,zz=pt(s0+(i+.5)*w/n,z+.12+.24*r,.25+.5*r);inst('fruit',x,y,zz+.02,R.random()*6,1.25,R.randrange(6))
        for r in range(3): 
            a,b,c,d=pt(s0+.05,z,.02+.5*r),pt(s1-.05,z,.02+.5*r),pt(s1-.05,z,.5+.5*r),pt(s0+.05,z,.5+.5*r);SK.prism([a[:2],b[:2],c[:2],d[:2]],z,z+.12+.24*r,'wood',(1,.9,.75))
    elif kind=='jars':
        for i in range(int(w/.42)):
            for r in range(3):
                x,y,zz=pt(s0+.25+i*.42+R.uniform(-.05,.05),z,.3+.55*r);inst('jar',x,y,zz,R.random()*6,R.uniform(1.4,2.1),R.randrange(4))
    elif kind=='cloth':
        n=int(w/.42)
        for i in range(n):
            u=s0+.1+(w-.2)*i/n;c=R.choice(CLOTH);a=pt(u,z+R.uniform(.5,.9),.3);b=pt(u+.36,z+R.uniform(.5,.9),.3);SK.quad(a,b,(b[0],b[1],z+2.2),(a[0],a[1],z+2.2),'cloth',c)
        for i in range(int(w/.3)):
            for r in range(3): x,y,zz=pt(s0+.2+i*.3,z+.45+.17*r,.75);inst('roll',x,y,zz,ang,1,R.randrange(len(CLOTH)))
        a,b,c,d=pt(s0+.05,z,.5),pt(s1-.05,z,.5),pt(s1-.05,z,1.05),pt(s0+.05,z,1.05);SK.prism([a[:2],b[:2],c[:2],d[:2]],z,z+.42,'wood',(1,.85,.7))
    elif kind=='copper':
        for i in range(int(w/.38)):
            for r in range(3): x,y,zz=pt(s0+.2+i*.38,z+.05+.5*r,.3+.3*r);inst('copper',x,y,zz,R.random()*6,R.uniform(1,1.5),R.randrange(4))
        for r in(1,2):
            a,b,c,d=pt(s0+.05,z,.15+.3*r),pt(s1-.05,z,.15+.3*r),pt(s1-.05,z,.45+.3*r),pt(s0+.05,z,.45+.3*r);SK.prism([a[:2],b[:2],c[:2],d[:2]],z,z+.05+.5*r-.02,'wood')
    elif kind=='spice':
        n=int(w/.5)
        for r in range(2):
            for i in range(n): x,y,zz=pt(s0+(i+.5)*w/n,z+.35*r,.3+.55*r);inst('sack',x,y,zz,0,1,R.randrange(7))
        a,b,c,d=pt(s0+.05,z,.55),pt(s1-.05,z,.55),pt(s1-.05,z,1.15),pt(s0+.05,z,1.15);SK.prism([a[:2],b[:2],c[:2],d[:2]],z,z+.33,'wood')
    elif kind=='bread':
        a,b,c,d=pt(s0+.05,z,.1),pt(s1-.05,z,.1),pt(s1-.05,z,.9),pt(s0+.05,z,.9);SK.prism([a[:2],b[:2],c[:2],d[:2]],z,z+.75,'wood',(1,.9,.75))
        for i in range(int(w/.27)):
            for r in range(3):
                for q in range(R.randint(1,4)): x,y,zz=pt(s0+.2+i*.27,z+.76+.045*q,.23+.27*r);inst('bread',x,y,zz,R.random()*6,1)
    elif kind=='basket':
        for i in range(int(w/.42)):
            for q in range(R.randint(2,5)): x,y,zz=pt(s0+.25+i*.42,z+.13*q,.35);inst('basket',x,y,zz,R.random()*6,1.2,R.randrange(3))
KINDS=['fruit','jars','cloth','copper','spice','bread','basket','fruit','cloth']
def cloth_line(p,q,z,n=None):
    L=math.dist(p,q);tx,ty=(q[0]-p[0])/L,(q[1]-p[1])/L
    for e in(p,q): SK.box((e[0],e[1],z),(.035,0),.035,2.5,'wood',(.9,.8,.65))
    sag=lambda t:z+2.42-.35*4*t*(1-t)*L/7
    m=8
    for i in range(m):
        a,b=i/m,(i+1)/m;A_=(p[0]+tx*L*a,p[1]+ty*L*a,sag(a));B=(p[0]+tx*L*b,p[1]+ty*L*b,sag(b));SK.quad(A_,B,(B[0],B[1],B[2]+.02),(A_[0],A_[1],A_[2]+.02),'rope')
    s=.25
    while s<L-.6:
        w=R.uniform(.35,1.1);kind=R.random();c=R.choice(CLOTH);
        if s+w>L-.2: break
        h=R.uniform(.6,1.35);sw=R.uniform(-.28,.28)
        n=5;nx,ny=-ty,tx
        def P_(u,v): # u along, v down 0..1
            t=(s+w*u)/L;f=(.05*math.sin(u*9+s*5)+sw*v*v)*1;return (p[0]+tx*(s+w*u)+nx*f,p[1]+ty*(s+w*u)+ny*f,sag(t)-h*v)
        if kind<.45: # a tunic: body and two sleeves
            for i in range(n):
                for j in range(3):
                    SK.quad(P_(i/n,(j+1)/3),P_((i+1)/n,(j+1)/3),P_((i+1)/n,j/3),P_(i/n,j/3),'cloth',c)
            for u0,u1 in((-.28,0),(1,1.28)): SK.quad(P_(u0,.32),P_(u1,.32),P_(u1,.02),P_(u0,.02),'cloth',c)
            s+=w*1.6+.1
        else:
            for i in range(n):
                for j in range(3): SK.quad(P_(i/n,(j+1)/3),P_((i+1)/n,(j+1)/3),P_((i+1)/n,j/3),P_(i/n,j/3),'cloth',c)
            s+=w+R.uniform(.06,.3)
def inset(q,d):
    q=ccw(q);n=len(q);out=[]
    for i in range(n):
        a,b,c=q[i-1],q[i],q[(i+1)%n];n1=outward(a,b);n2=outward(b,c);k=1+n1[0]*n2[0]+n1[1]*n2[1];k=max(k,.35);out.append((b[0]-(n1[0]+n2[0])*d/k,b[1]-(n1[1]+n2[1])*d/k))
    return out
def lerpq(q,u,v): return tuple((q[0][k]*(1-u)+q[1][k]*u)*(1-v)+(q[3][k]*(1-u)+q[2][k]*u)*v for k in(0,1))
def roof(q,z,mat,tint,near,ph=None,busy=True):
    """parapet, earth roof, and the life on it"""
    ph=ph or R.uniform(.82,.98);i=inset(q,.3);n=4
    for k in range(n):
        a,b=q[k],q[(k+1)%n];c,d=i[(k+1)%n],i[k]
        SK.quad((*a,z+ph),(*b,z+ph),(*c,z+ph),(*d,z+ph),'stone',(1,.97,.9));SK.quad((*c,z),(*d,z),(*d,z+ph),(*c,z+ph),mat,tint)
    SK.quad(*[(*p,z) for p in i],'roof',(R.uniform(.85,1.1),)*3)
    L=math.dist(q[0],q[1]);W=math.dist(q[1],q[2]);j=inset(q,.75)
    if not near or not busy or min(L,W)<4: 
        if busy and R.random()<.5 and min(L,W)>3.5: a=lerpq(j,.1,.3);b=lerpq(j,.9,.35);cloth_line(a,b,z)
        return
    r=R.random();ang=math.atan2(q[1][1]-q[0][1],q[1][0]-q[0][0])
    if r<.8:
        for t in ([.25] if R.random()<.3 else [.12,.5]): cloth_line(lerpq(j,.03,t),lerpq(j,.97,t+R.uniform(-.05,.05)),z)
        if R.random()<.7: x,y=lerpq(j,R.uniform(.2,.8),.36);inst('woman_stand',x,y,z,R.random()*6)
    if R.random()<.5: # a reed mat for shade on four poles
        c=lerpq(j,.72,.74);u=(math.cos(ang)*1.3,math.sin(ang)*1.3);v=(-u[1]*.8,u[0]*.8);p=[(c[0]+a*u[0]+b*v[0],c[1]+a*u[1]+b*v[1]) for a,b in((-1,-1),(1,-1),(1,1),(-1,1))]
        for w in p: SK.box((*w,z),(.04,0),.04,2.15,'wood')
        SK.quad(*[(*w,z+2.15+.1*k) for k,w in enumerate(p)],'reed');inst(R.choice(['sit_floor','sit_floor','woman_stand','man_stand']),c[0],c[1],z,R.random()*6);SK.box((c[0],c[1],z+.02),(u[0]*.8,u[1]*.8),.75,.03,'cloth',R.choice(CLOTH))
    for _ in range(R.randint(1,3)): 
        x,y=lerpq(j,R.choice([.03,.97]),R.random())
        for k in range(R.randint(2,4)): inst('jar',x+R.uniform(-.4,.4),y+R.uniform(-.4,.4),z,R.random()*6,R.uniform(1.3,2),R.randrange(4))
    if R.random()<.45: # fruit drying on a cloth
        x,y=lerpq(j,.3,.75);u=(math.cos(ang)*.9,math.sin(ang)*.9);SK.box((x,y,z+.01),u,.6,.02,'cloth',(.9,.86,.74));c=R.choice([(.35,.16,.1),(.75,.35,.08),(.45,.12,.1)])
        for a in range(9):
            for b in range(6): inst('dry',x+u[0]*(a-4)/4.6-u[1]*(b-2.5)/4,y+u[1]*(a-4)/4.6+u[0]*(b-2.5)/4,z+.05,0,1,CLOTH.index(R.choice(CLOTH)) if 0 else (0 if c[0]<.4 else 1 if c[0]>.7 else 2))
    if R.random()<.35: x,y=lerpq(j,.5,.93);SK.box((x,y,z),(math.cos(ang)*.35,math.sin(ang)*.35),.16,.32,'stone')
    if R.random()<.6: x,y=lerpq(j,R.random(),.95);inst('pot',x,y,z,0,R.uniform(1,1.6))
    if R.random()<.5: x,y=lerpq(j,R.uniform(.1,.9),R.uniform(.05,.6));inst(R.choice(['man_stand','woman_stand','child','elder']),x,y,z,R.random()*6)
    if R.random()<.7:
        for k in range(R.randint(1,3)): # a rug airing over the parapet, inside face up
            e=R.randrange(4);a,b=q[e],q[(e+1)%4];L2=math.dist(a,b)
            if L2<4: continue
            s=R.uniform(.5,L2-2.2);tx,ty=(b[0]-a[0])/L2,(b[1]-a[1])/L2;nx,ny=ty,-tx;w=R.uniform(1,1.7);c=R.choice(CLOTH);p0=(a[0]+tx*s+nx*.04,a[1]+ty*s+ny*.04);p1=(p0[0]+tx*w,p0[1]+ty*w)
            dr=R.uniform(.7,1.2);SK.quad((*p0,z+ph-dr),(*p1,z+ph-dr),(*p1,z+ph+.03),(*p0,z+ph+.03),'cloth',c);i0=(p0[0]-nx*.4,p0[1]-ny*.4);i1=(p1[0]-nx*.4,p1[1]-ny*.4);SK.quad((*p0,z+ph+.03),(*p1,z+ph+.03),(*i1,z+ph+.03),(*i0,z+ph+.03),'cloth',c)
LOWF=lambda x,y:False
def house(q,near,street_edges=(),big=False):
    """q: footprint (ccw); street_edges: indices of the edges that face a way (may hold shops)"""
    q=ccw(q);g=[hz(*p) for p in q];gm=min(g);gx=max(g)
    mat=R.choices(['ashlar','rubble','plaster','earth'],[.40,.20,.30,.10])[0];b=R.uniform(.88,1.1);w=R.uniform(-.04,.06);tint=(b*(1+w),b,b*(1-w))
    if mat=='plaster': tint=R.choice([(1.06,1.06,1.06),(1.05,1.03,1),(1.04,.90,.72),(1.04,.84,.72),(1.02,.97,.84),(.98,.80,.62)])
    st=R.choices([1,2,3],[.28,.52,.2] if not big else [0,.5,.5])[0]
    if LOWF(sum(p[0] for p in q)/4,sum(p[1] for p in q)/4): st=1
    sh=R.uniform(2.9,3.3);z=gx+sh*st+R.uniform(-.1,.2);base=gm-1.2
    for k in range(4):
        a,b2=q[k],q[(k+1)%4];L=math.dist(a,b2);ops=[];zs=max(hz(*a),hz(*b2));face=k in street_edges
        shop=face and near and L>5 and R.random()<(.92 if big else .35)
        if shop:
            n=max(1,int(L//4.2));w=L/n;door_at=R.randrange(n) if n>1 and R.random()<.6 else -1
            for i in range(n):
                s0=w*i+.55;s1=w*(i+1)-.55
                if i==door_at: ops.append((w*i+w/2-.55,w*i+w/2+.55,zs,zs+2.1,'door'));continue
                s0,s1=max(s0,w*i+w/2-1.7),min(s1,w*i+w/2+1.7);ops.append((s0,s1,zs+.05,zs+2.45,'shop'))
        elif face or R.random()<.3:
            if L>2.4: s=R.uniform(.7,L-1.7);ops.append((s,s+1.0,zs,zs+2.05,'door'))
            if L>6 and near: s=ops[-1][1]+1.2; 
        for f in range(1 if (face or near) else 1,st):
            zf=gx+sh*f;n=int(L//2.7)
            for i in range(n):
                if R.random()<.72: s=L*(i+.5)/n;ww=R.choice([.42,.5,.6]);hh=R.choice([1.0,1.2,1.4]);ops.append((s-ww,s+ww,zf+1.0,zf+1.0+hh,R.choice(['win','win','shut'])))
        if st==1 or not shop:
            n=int(L//3)
            for i in range(n):
                s=L*(i+.5)/n
                if R.random()<.4 and not any(o[0]-.7<s<o[1]+.7 and o[2]<zs+2.9 for o in ops) and zs+2.6<z-.2: ops.append((s-.25,s+.25,zs+2.0,zs+2.5,'win'))
        if not near: ops=[o for o in ops if o[4]!='shop'][:8]
        pt=wall(a,b2,base,z,mat,tint,ops,uz=gx)
        ang=math.atan2(b2[1]-a[1],b2[0]-a[0]);nx,ny=outward(a,b2)
        for o in ops:
            if o[4]=='shop':
                kd=R.choice(KINDS);shop_goods(pt,o[0]+.1,o[1]-.1,o[2],kd,ang);
                if R.random()<.85: x,y,_=pt(R.uniform(o[0]+.5,o[1]-.5),0,2.0);inst(R.choice(['man_stand','man_stand','woman_stand','elder']),x,y,o[2],math.atan2(ny,nx),1)
                # wares on the ground beside the opening, against the wall
                x,y,_=pt((o[0]+o[1])/2,0,-R.uniform(.9,1.4));
                if R.random()<.8: inst(R.choice(['man_stand','woman_stand','point','woman_stand','elder']),x+R.uniform(-.5,.5),y+R.uniform(-.5,.5),None,math.atan2(-ny,-nx)+R.uniform(-.5,.5))
                for e in(o[0]-.32,o[1]+.32):
                    x,y,_=pt(e,0,-.3);r=R.random()
                    if r<.3: inst('jar',x,y,None,R.random()*6,2.2,R.randrange(4))
                    elif r<.6: inst('fruit',x,y,None,R.random()*6,1.3,R.randrange(6))
                    elif r<.75: inst('sack',x,y,None,0,1,R.randrange(7))
    roof(q,z,mat,tint,near)
    L,W=math.dist(q[0],q[1]),math.dist(q[1],q[2])
    if min(L,W)>5.5 and R.random()<.38: # an upper room (aliyah) on part of the roof
        u=R.uniform(.4,.55);r=[q[0],lerpq(q,u,0),lerpq(q,u,1),q[3]] if R.random()<.5 else [lerpq(q,1-u,0),q[1],q[2],lerpq(q,1-u,1)];z2=z+R.uniform(2.5,2.9)
        for k in range(4):
            a,b2=r[k],r[(k+1)%4];Lw=math.dist(a,b2);ops=[(Lw*.5-.35,Lw*.5+.35,z+1.1,z+1.9,'win')] if R.random()<.6 and Lw>2 else [(Lw*.5-.5,Lw*.5+.5,z,z+1.95,'door')] if Lw>2 else []
            wall(a,b2,z,z2,mat,tint,ops,uz=gx)
        roof(r,z2,mat,tint,near,busy=R.random()<.4)
    return z
def court(q,near):
    """an open court: walls, stairs, an oven, jars, a line of washing, people"""
    q=ccw(q);g=[hz(*p) for p in q];gz=sum(g)/4;tint=(R.uniform(.9,1.05),)*3
    for k in range(4): 
        a,b=q[k],q[(k+1)%4];L=math.dist(a,b);ops=[(L*.4,L*.4+1.2,hz(*a),hz(*a)+2.1,'door')] if k==0 and L>3 else [];wall(a,b,min(g)-1,max(g)+2.5,'rubble',tint,ops)
    i=inset(q,.35)
    for k in range(4): a,b=i[(k+1)%4],i[k];wall(a,b,min(g)-1,max(g)+2.5,'rubble',tint);SK.quad((*q[k],max(g)+2.5),(*q[(k+1)%4],max(g)+2.5),(*i[(k+1)%4],max(g)+2.5),(*i[k],max(g)+2.5),'stone')
    z=max(g)+.02;SK.quad(*[(*p,z) for p in i],'pave',(1,.96,.88))
    if not near: return
    j=inset(q,.9);cloth_line(lerpq(j,.05,.3),lerpq(j,.95,.3),z)
    if min(math.dist(q[0],q[1]),math.dist(q[1],q[2]))>7: cloth_line(lerpq(j,.05,.62),lerpq(j,.95,.66),z)
    for _ in range(R.randint(3,6)): x,y=lerpq(j,R.random(),R.choice([0,1]));inst('jar',x,y,z,R.random()*6,R.uniform(1.4,2.4),R.randrange(4))
    x,y=lerpq(j,.12,.9);inst('oven',x,y,z)
    for _ in range(R.randint(2,4)): x,y=lerpq(j,R.uniform(.1,.9),R.uniform(.1,.9));inst(R.choice(['woman_stand','child','woman_stand','sit_floor','elder','woman_walk']),x,y,z,R.random()*6)

def pillar(x,y,z,h,r=.3):
    n=8
    for i in range(n):
        a=2*math.pi*i/n;b=2*math.pi*(i+1)/n
        for r0,r1,z0_,z1_ in((r*1.3,r*1.3,0,.25),(r,r*.86,.25,h-.4),(r*.9,r*1.45,h-.4,h)): SK.quad((x+r0*math.cos(a),y+r0*math.sin(a),z+z0_),(x+r0*math.cos(b),y+r0*math.sin(b),z+z0_),(x+r1*math.cos(b),y+r1*math.sin(b),z+z1_),(x+r1*math.cos(a),y+r1*math.sin(a),z+z1_),'stone',(1.12,1.1,1.05))
def mansion(q):
    """a great house of the upper city: two storeys of ashlar, a columned gallery above them, a court on the roof"""
    q=ccw(q);k=min(range(4),key=lambda i:-outward(q[i],q[(i+1)%4])[0]);q=q[k:]+q[:k]   # side 0 faces east
    g=[hz(*p) for p in q];gx=max(g);b=min(g)-1.2;z1=gx+7.2;t=(1.06,1.04,.98)
    for i in range(4):
        a,c=q[i],q[(i+1)%4];L=math.dist(a,c);n=int(L//3.4);ops=[(L*(e+.5)/n-.6,L*(e+.5)/n+.6,gx+4.2,gx+5.9,'win') for e in range(n)]+[(L*(e+.5)/n-.45,L*(e+.5)/n+.45,gx+1.2,gx+2.4,'win') for e in range(n) if e!=n//2]
        zs=max(hz(*a),hz(*c))
        if zs+2.9<gx+4: ops.append((L*(n//2+.5)/n-.9,L*(n//2+.5)/n+.9,zs,zs+2.8,'door'))
        wall(a,c,b,z1,'ashlar',t,ops,uz=gx)
    roof(q,z1,'ashlar',t,True)
    f=lambda u,v:lerpq(q,u,v);back=[f(.04,.42),f(.96,.42),f(.96,.97),f(.04,.97)];z2=z1+3.7
    for i in range(4): a,c=back[i],back[(i+1)%4];L=math.dist(a,c);n=max(1,int(L//3.4));wall(a,c,z1,z2,'plaster',(1.05,1.03,1),[(L*(e+.5)/n-.55,L*(e+.5)/n+.55,z1,z1+2.4,'door') for e in range(n)] if i==0 else [],uz=gx)
    m=max(4,int(math.dist(q[0],q[1])//2.6))
    for e in range(m+1): x,y=f(.05+.9*e/m,.16);pillar(x,y,z1,3.3)
    top=[f(.02,.12),f(.98,.12),f(.98,.99),f(.02,.99)];SK.prism(ccw(top),z1+3.3,z2+.1,'stone',(1.1,1.08,1.03));roof(top,z2+.1,'plaster',(1.05,1.03,1),True)
    for _ in range(6): x,y=f(R.uniform(.1,.9),R.uniform(.2,.38));inst(R.choice(['man_stand','woman_stand','elder','sit_floor','child']),x,y,z1,R.random()*6)
def city_wall(pts):
    """the city's wall with its towers and battlements"""
    for a,b in zip(pts,pts[1:]):
        L=math.dist(a,b);n=max(1,round(L/34));tx,ty=(b[0]-a[0])/L,(b[1]-a[1])/L
        for i in range(n):
            p=(a[0]+tx*L*i/n,a[1]+ty*L*i/n);c=(p[0]+tx*L/n/2,p[1]+ty*L/n/2);z=hz(*c);SK.box((*c,z-6),(tx*L/n/2,ty*L/n/2),1.7,6+9.5,'ashlar',(1,.97,.9))
            for e in range(int(L/n/2.2)): u=(e+.5)*2.2;SK.box((p[0]+tx*u-ty*1.4,p[1]+ty*u+tx*1.4,z+9.5),(tx*.6,ty*.6),.3,1.1,'ashlar')
            zt=hz(*p);h=15 if i%2 else 18;SK.box((*p,zt-6),(tx*4.4,ty*4.4),4.4,6+h,'ashlar',(1.05,1.02,.95))
            for sx in(-1,1):
                for e in(-3.6,-1.2,1.2,3.6): SK.box((p[0]+tx*e-ty*4.1*sx,p[1]+ty*e+tx*4.1*sx,zt+h),(tx*.65,ty*.65),.35,1.2,'ashlar');SK.box((p[0]+tx*4.1*sx-ty*e,p[1]+ty*4.1*sx+tx*e,zt+h),(-ty*.65,tx*.65),.35,1.2,'ashlar')
