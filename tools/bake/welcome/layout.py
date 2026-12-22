# streets, lots and crowds: fills city.SK and city.INST
from city import *
def seg_d(p,a,b):
    dx,dy=b[0]-a[0],b[1]-a[1];t=max(0,min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy or 1)));return math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)
CAM=(196.8,220.8);MK=(-243,146);MR=22
XC=[-70,-98,-124,-150,-176,-203,-240,-268,-297,-328,-361,-396,-433,-473,-515]
HD=[243.6,246.2,248.7,251.2,254.0,257.2,260.2,262.8,265.4,268.2,270.9,273.6,276.2,278.8]
def node(i,j):
    a=math.radians(HD[j]);x=XC[i]+4*math.sin(j*1.3+i*.6);t=(CAM[0]-x)/-math.sin(a);y=CAM[1]+math.cos(a)*t+3.2*math.sin(i*1.1+j*2.3)*(j!=5);return (x,y)
half_u=[2.6,1.5,1.7,1.5,1.7,1.5,3.0,1.5,1.7,1.5,1.7,1.5,2.0,1.5,1.7];half_v=[1.6,1.7,1.5,1.8,1.6,4.6,1.7,1.7,3.2,1.6,1.7,1.5,1.7,1.6]
ways=[]
for i in range(len(half_u)): ways.append(([node(i,j) for j in range(len(half_v))],half_u[i]))
for j in range(len(half_v)): ways.append(([node(i,j) for i in range(len(half_u))][::-1],half_v[j]))
NU=len(half_u);MAIN=NU+5
import city as C_
C_.LOWF=lambda x,y: 0<((x-MK[0])*.96+(y-MK[1])*.17)-MR<27 and abs(-(x-MK[0])*.17+(y-MK[1])*.96)<20
def quarter(x,y): h=math.degrees(math.atan2(x-CAM[0],y-CAM[1]))%360;return -520<x<-62 and HD[0]-1.3<h<HD[-1]+1.3
def blind(x,y): # behind the Heichal, seen from the eye
    h=math.degrees(math.atan2(x-CAM[0],y-CAM[1]))%360;return x<-10 and 235.2<h<250.5
# smooth the ground across the ways so the paving lies flat
def carve():
    W=np.zeros_like(H);Z=np.zeros_like(H);H0=H.copy()
    for pts,hw in ways:
        for a,b in zip(pts,pts[1:]):
            L=math.dist(a,b);n=max(2,int(L/1.2))
            for k in range(n+1):
                x=a[0]+(b[0]-a[0])*k/n;y=a[1]+(b[1]-a[1])*k/n;z=hz(x,y);r=hw+2.5;i0=int((x-r-x0)/S);j0=int((y-r-y0)/S);m=int(2*r/S)+2
                for jj in range(j0,j0+m):
                    for ii in range(i0,i0+m):
                        d=math.hypot(x0+ii*S-x,y0+jj*S-y)
                        if d<r: w=(1-d/r)**2+1e-3;W[jj,ii]+=w;Z[jj,ii]+=w*z
    k=np.clip(W*3,0,1);H[:]=np.where(W>0,H0*(1-k)+k*Z/np.maximum(W,1e-9),H0)
carve()
def drape(pts,hw,mat='pave',tint=(1,1,1),lift=.07):
    for a,b in zip(pts,pts[1:]):
        L=math.dist(a,b);n=max(1,int(L/2));tx,ty=(b[0]-a[0])/L,(b[1]-a[1])/L;px,py=-ty*hw,tx*hw
        for k in range(n):
            c0=(a[0]+tx*L*k/n,a[1]+ty*L*k/n);c1=(a[0]+tx*L*(k+1)/n,a[1]+ty*L*(k+1)/n);u0=L*k/n;u1=L*(k+1)/n
            for s0,s1 in((-1,0),(0,1)):
                q=[(c0[0]+px*s1,c0[1]+py*s1),(c0[0]+px*s0,c0[1]+py*s0),(c1[0]+px*s0,c1[1]+py*s0),(c1[0]+px*s1,c1[1]+py*s1)]
                SK.quad(*[(*p,hz(*p)+lift) for p in q],mat,tint,((s1*hw,u0),(s0*hw,u0),(s0*hw,u1),(s1*hw,u1)))
for p,h in ways: drape(p,h+.9)
def split(q,near,edges,depth=0):
    """edges: which of the 4 sides lie on a way"""
    L=(math.dist(q[0],q[1])+math.dist(q[2],q[3]))/2;W=(math.dist(q[1],q[2])+math.dist(q[3],q[0]))/2
    mx=R.uniform(8.5,13)
    if max(L,W)>mx:
        t=R.uniform(.4,.6)
        if L>=W: a=lerpq(q,t,0);b=lerpq(q,t,1);split([q[0],a,b,q[3]],near,(edges[0],0,edges[2],edges[3]),depth+1);split([a,q[1],q[2],b],near,(edges[0],edges[1],edges[2],0),depth+1)
        else: a=lerpq(q,1,t);b=lerpq(q,0,t);split([q[0],q[1],a,b],near,(edges[0],edges[1],0,edges[3]),depth+1);split([b,a,q[2],q[3]],near,(0,edges[1],edges[2],edges[3]),depth+1)
        return
    cx=sum(a[0] for a in q)/4;cy=sum(a[1] for a in q)/4
    if math.hypot(cx-MK[0],(cy-MK[1])*1.15)<MR+2: return
    se=[k for k in range(4) if edges[k]]
    if min(L,W)>5 and (R.random()<(.16 if se else .5)): court(q,near)
    else: house(q,near,se,big=near and any(edges[k]>1 for k in range(4)))
ROSE=None
for i in range(NU-1):
    for j in range(len(half_v)-1):
        q=ccw([node(i,j),node(i+1,j),node(i+1,j+1),node(i,j+1)]);
        if blind(*q[0]) and blind(*q[2]): continue
        ix=[(i,j),(i+1,j),(i+1,j+1),(i,j+1)];pos={node(*k):k for k in ix};d=[]
        for k in range(4):
            a,b=pos[q[k]],pos[q[(k+1)%4]];d.append((half_u[a[0]] if a[0]==b[0] else half_v[a[1]])+.1)
        n=[outward(q[k],q[(k+1)%4]) for k in range(4)];p=[]
        for k in range(4):
            b=q[k];n1=n[k-1];n2=n[k];d1=d[k-1];d2=d[k];det=n1[0]*n2[1]-n1[1]*n2[0];rx=n1[0]*b[0]+n1[1]*b[1]-d1;ry=n2[0]*b[0]+n2[1]*b[1]-d2;p.append(((rx*n2[1]-ry*n1[1])/det,(n1[0]*ry-n2[0]*rx)/det))
        if (i,j)==(9,8): ROSE=p;continue
        if (i,j) in((7,3),(9,3),(8,10),(10,6),(6,12),(12,9),(11,4),(13,7)): mansion([lerpq(p,.04,.05),lerpq(p,.96,.05),lerpq(p,.96,.95),lerpq(p,.04,.95)]);continue
        split(p,q[0][0]>-420,tuple(2 if h>2.2 else 1 for h in d))
# the rest of the city: simpler houses in rows on the slopes to the west and north
def far_quarter(x0_,y0_,x1_,y1_,sx,sy,dens,rot):
    c,s=math.cos(rot),math.sin(rot);cx,cy=(x0_+x1_)/2,(y0_+y1_)/2;nx=int((x1_-x0_)/sx);ny=int((y1_-y0_)/sy)
    for a in range(-1,nx+1):
        for b in range(-1,ny+1):
            X=x0_+a*sx+3*math.sin(b*1.3);Y=y0_+b*sy+3*math.sin(a*.9);f=lambda u,v:(cx+(X+u-cx)*c-(Y+v-cy)*s,cy+(X+u-cx)*s+(Y+v-cy)*c);m=f(sx/2,sy/2)
            if quarter(*m) or blind(*m): continue
            if m[0]>-34 and m[1]>-34 and m[1]<278: continue
            if m[0]>-62 and m[1]>-34: continue
            h_=math.degrees(math.atan2(m[0]-CAM[0],m[1]-CAM[1]))%360
            if not 203<h_<284: continue
            if R.random()>dens: continue
            q=[f(1.4,1.4),f(sx-1.4,1.4),f(sx-1.4,sy-1.4),f(1.4,sy-1.4)];split(q,math.hypot(m[0]-CAM[0],m[1]-CAM[1])<470,(1,1,1,1))
far_quarter(-660,-420,-52,340,30,25,.95,.06)
far_quarter(-60,-330,250,-60,30,26,.93,-.05)
# ---- people in the ways
def along(pts,hw,step,near=True,kinds=None,flow=None):
    for a,b in zip(pts,pts[1:]):
        L=math.dist(a,b);tx,ty=(b[0]-a[0])/L,(b[1]-a[1])/L;s=R.uniform(0,step)
        while s<L:
            o=R.uniform(-hw*.8,hw*.8);x=a[0]+tx*s-ty*o;y=a[1]+ty*s+tx*o;up=(R.random()<(flow if flow is not None else .5));h=math.atan2(ty,tx)+(math.pi if up else 0)+R.gauss(0,.15)
            k=R.choice(kinds or ['walk','walk','walk','woman_walk','woman_walk','child_walk','elder_walk','basket','jug','walk','wood','woman_walk'])
            inst(k,x,y,None,h)
            if R.random()<.18: # a pair or family abreast
                inst(R.choice(['woman_walk','child_walk','walk']),x-ty*.75,y+tx*.75,None,h+R.gauss(0,.06))
            s+=R.expovariate(1/step)
for k,(p,h) in enumerate(ways):
    big=h>2.2;along(p,h,.9 if k==MAIN else 1.6 if big else 4.5)
for _ in range(110): # knots of people talking in the market street and its crossings
    p,h=R.choice([ways[MAIN],ways[MAIN],ways[6],ways[NU+8]]);i=R.randrange(len(p)-1);t=R.random();x=p[i][0]*(1-t)+p[i+1][0]*t+R.uniform(-h,h)*.6;y=p[i][1]*(1-t)+p[i+1][1]*t+R.uniform(-h,h)*.6;n=R.randint(2,4)
    for q in range(n): g=q*2*math.pi/n+R.random()*.5;inst(R.choice(['man_stand','man_stand','woman_stand','elder','point','child']),x+.62*math.cos(g),y+.62*math.sin(g),None,g+math.pi)
def flock(x,y,h,n,kinds,shep=True,z=None):
    for k in range(n): u=R.gauss(0,1.5);v=R.gauss(0,.8);inst(R.choice(kinds),x+math.cos(h)*u-math.sin(h)*v,y+math.sin(h)*u+math.cos(h)*v,z,h+R.gauss(0,.2))
    if shep: inst('walk',x-math.cos(h)*3.6,y-math.sin(h)*3.6,z,h);inst('walk',x+math.cos(h)*3.4,y+math.sin(h)*3.4,z,h)
for (i,j) in((8,5),(10,5),(6,7),(11,8),(6,10)): x,y=node(i,j);flock(x,y,.2,12,['lamb','ewe','lamb','goat'])
# ---- the plaza below the southern gates, its steps, and the pilgrims going up
def crowd(x0_,y0_,x1_,y1_,n,z,kinds,h=None,avoid=lambda x,y:False):
    pts=[]
    for _ in range(n*4):
        if len(pts)>=n: break
        x,y=R.uniform(x0_,x1_),R.uniform(y0_,y1_)
        if avoid(x,y) or any((x-a)**2+(y-b)**2<.55 for a,b in pts[-60:]): continue
        pts.append((x,y));k=R.choice(kinds);inst(k,x,y,z,(R.random()*6.28 if h is None else h(x,y)+R.gauss(0,.35)))
WALK=['walk','walk','walk','woman_walk','woman_walk','child_walk','elder_walk','led_lamb','basket','dove','birds','led_goat']
STAND=['man_stand','man_stand','woman_stand','woman_stand','elder','child','man_stand']
def temple_crowds(drop):
    """drop(x,y,lo,hi) -> z of the floor there, or None (a wall, a roof, a stair's edge)"""
    taken={}
    def free(x,y,r=.62):
        c=(int(x//1),int(y//1))
        for a in(-1,0,1):
            for b in(-1,0,1):
                for p in taken.get((c[0]+a,c[1]+b),()):
                    if (p[0]-x)**2+(p[1]-y)**2<r*r: return False
        return True
    def put(k,x,y,lo,hi,h,r=.62):
        if not free(x,y,r): return False
        z=drop(x,y,lo,hi)
        if z is None: return False
        taken.setdefault((int(x//1),int(y//1)),[]).append((x,y));inst(k,x,y,z,h);return True
    def crowd(a0,b0,a1,b1,n,lo,hi,kinds,h=None,r=.62):
        c=0
        for _ in range(n*5):
            if c>=n: break
            x,y=R.uniform(a0,a1)*A,R.uniform(b0,b1)*A;c+=put(R.choice(kinds),x,y,lo,hi,R.random()*6.28 if h is None else h(x,y)+R.gauss(0,.3),r)
        return c
    def knots(a0,b0,a1,b1,n,lo,hi,kinds,m=(3,6)):
        for _ in range(n):
            x,y=R.uniform(a0,a1)*A,R.uniform(b0,b1)*A;c=R.randint(*m)
            for q in range(c): g=q*2*math.pi/c+R.random()*.4;put(R.choice(kinds),x+.36*c**.7*math.cos(g),y+.36*c**.7*math.sin(g),lo,hi,g+math.pi,.5)
    def beasts(a0,b0,a1,b1,n,lo,hi,kinds,h):
        for _ in range(n):
            x,y=R.uniform(a0,a1)*A,R.uniform(b0,b1)*A
            for q in range(R.randint(4,8)): put(R.choice(kinds),x+R.gauss(0,1.5),y+R.gauss(0,.9),lo,hi,h+R.gauss(0,.3),.75)
            put('walk',x-math.cos(h)*3,y-math.sin(h)*3,lo,hi,h)
    # the court north of the Temple: everyone goes round by the right, so here they walk west (Middot 2:2); lambs and goats
    # are led to the northern gates
    W=lambda x,y:math.pi;G0=(-.05,.05)
    knots(60,427,478,478,75,*G0,STAND);beasts(200,432,455,470,17,*G0,['lamb','lamb','ewe','she_goat'],math.pi)
    crowd(24,426,480,479,640,*G0,WALK+['walk','woman_walk'],W);crowd(300,426,480,478,110,*G0,STAND)
    for x in range(8): put('led_bull' if x<3 else 'led_ram',R.uniform(230,430)*A,R.uniform(440,468)*A,*G0,math.pi+R.gauss(0,.2),2)
    crowd(24,24,480,240,1500,*G0,WALK+STAND);crowd(412,240,480,424,220,*G0,WALK+STAND,lambda x,y:math.pi/2)
    crowd(34,415,410,423,60,*G0,['walk','man_stand','levi_stand','led_lamb'],W)
    # the women's court: families, the kohanim and Levites passing through, people going up to the great gate
    N0=(6*A-.06,6*A+.06);knots(278,266,402,396,46,*N0,['woman_stand','woman_stand','woman_stand','child','elder','man_stand','man_stand'])
    crowd(280,312,402,350,90,*N0,['walk','walk','elder_walk','led_lamb','basket','woman_walk','kohen_walk','levi_walk','led_goat'],W);crowd(276,264,404,397,230,*N0,STAND+WALK[:7])
    crowd(262,316,278,345,22,6*A,13.6*A,['walk','kohen_walk','levi_walk','elder_walk','man_stand'],W,1.1)
    # the Azarah: Israelites in their strip, kohanim at work about the altar and to its north
    I0=(13.5*A-.3,13.6*A+.1);crowd(245,265,254,396,95,*I0,['man_stand','man_stand','elder','walk'],W);K0=(16*A-.08,16*A+.08)
    crowd(180,340,241,396,85,*K0,['kohen_stand','kohen_walk','kohen_carry','kohen_walk','kohen_stand'],None,1.0);crowd(234,266,241,396,34,*K0,['kohen_stand','levi_stand','kohen_walk'],None,1.0);crowd(180,265,241,303,40,*K0,['kohen_walk','kohen_wood','kohen_stand'],None,1.0)
    beasts(205,346,238,368,3,*K0,['lamb','goat'],1.5);crowd(100,265,176,284,30,*K0,['kohen_stand','kohen_walk'],None,1)
    crowd(183,322,200,339,14,16.2*A,22.1*A,['kohen_stand','kohen_walk'],lambda x,y:0,1.1)
    crowd(205,309,228,334,7,25*A-.1,25*A+.1,['kohen_stand','kohen_carry'],None,1.6)

def market():
    """the open market: paving, wares on mats, booths of cloth on poles standing free in the square, a cistern head"""
    n=26;c=(MK[0],MK[1],max(hz(*MK),hz(MK[0]+9,MK[1]),hz(MK[0]-9,MK[1]))+.1);ring=[(MK[0]+(MR+1)*math.cos(2*math.pi*i/n),MK[1]+(MR+1)/1.1*math.sin(2*math.pi*i/n)) for i in range(n)]
    for i in range(n):
        a,b=ring[i],ring[(i+1)%n]
        for r0,r1 in((0,.35),(.35,.7),(.7,1)):
            q=[(MK[0]+(p[0]-MK[0])*r_,MK[1]+(p[1]-MK[1])*r_) for p,r_ in((a,r0),(a,r1),(b,r1),(b,r0))];SK.quad(*[(*p,hz(*p)+.12) for p in q],'pave',(1.03,1,.95),tuple((p[0]*.9,p[1]*.9) for p in q))
    x,y=MK[0]-1,MK[1]-2;z=hz(x,y)+.1
    for k in range(12): a=2*math.pi*k/12;b=2*math.pi*(k+1)/12;q=[(x+1.1*math.cos(a),y+1.1*math.sin(a)),(x+1.1*math.cos(b),y+1.1*math.sin(b)),(x+.7*math.cos(b),y+.7*math.sin(b)),(x+.7*math.cos(a),y+.7*math.sin(a))];SK.prism(ccw(q),z,z+.75,'stone')
    for k in range(3): inst('jug',x+1.7*math.cos(k*2.1),y+1.7*math.sin(k*2.1),None,k*2.1+math.pi)
    B=0
    for ring_,cnt in((8,8),(14,15),(19.4,21)):
        for k in range(cnt):
            a=2*math.pi*(k+.3)/cnt;px,py=MK[0]+ring_*math.cos(a)*1.08,MK[1]+ring_*math.sin(a)*.98
            if abs((px-MK[0])*.23-(py-MK[1])*.97)<3.4 : continue      # the way through stays open
            u=(-math.sin(a),math.cos(a));v=(math.cos(a),math.sin(a));z=hz(px,py)+.12;c=[CLOTH[i] for i in(0,1,2,3,5,7,8,10)][B%8];B+=1;c2=(.93,.89,.80);L,W_=1.7,1.15
            P4=[(px+s_*L*u[0]+t*W_*v[0],py+s_*L*u[1]+t*W_*v[1]) for s_,t in((-1,-1),(1,-1),(1,1),(-1,1))]
            if ring_>10 or k%2==0:
                for w in P4: SK.box((*w,z),(.045,0),.045,2.35,'wood')
                m=8
                for i in range(m):
                    for j in range(4):
                        f=lambda i_,j_:(P4[0][0]+(P4[1][0]-P4[0][0])*i_/m+(P4[3][0]-P4[0][0])*j_/4,P4[0][1]+(P4[1][1]-P4[0][1])*i_/m+(P4[3][1]-P4[0][1])*j_/4,z+2.38-.22*math.sin(math.pi*i_/m)*math.sin(math.pi*j_/4))
                        SK.quad(f(i,j),f(i+1,j),f(i+1,j+1),f(i,j+1),'cloth',c if i%2 else c2)
            SK.box((px,py,z),(u[0]*1.5,u[1]*1.5),.7,.05,'cloth',R.choice(CLOTH));kd=['fruit','jar','sack','fruit','bread','copper','basket','roll'][B%8]
            for i in range(7):
                for j in range(3):
                    e=(i-3)*.42;g=(j-1)*.44;inst(kd,px+u[0]*e+v[0]*g,py+u[1]*e+v[1]*g,z+.06,a if kd=='roll' else R.random()*6,1.25 if kd!='jar' else R.uniform(1.2,1.9),R.randrange(12))
            inst(R.choice(['sit_floor','man_stand','woman_stand']),px+v[0]*1.35,py+v[1]*1.35,None,a+math.pi)
            for q_ in range(R.randint(1,3)): e=R.uniform(-1.3,1.3);inst(R.choice(['man_stand','woman_stand','elder','woman_stand','point','child']),px+u[0]*e-v[0]*1.5,py+u[1]*e-v[1]*1.5,None,a+R.gauss(0,.3))
    for _ in range(130):
        a=R.random()*6.28;r_=MR*math.sqrt(R.random())*.9;inst(R.choice(['walk','woman_walk','child_walk','walk','basket','elder_walk','jug']),MK[0]+r_*math.cos(a),MK[1]+r_*math.sin(a),None,R.random()*6.28)
    flock(MK[0]+4,MK[1]+3.5,2.6,9,['lamb','ewe','lamb','goat'])
market()
city_wall([(-552,-300),(-548,-120),(-556,60),(-540,190),(-552,345)])
