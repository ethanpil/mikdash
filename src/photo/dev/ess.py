import numpy as np
rng=np.random.default_rng(1); N=40000
u=rng.random((N,2))
def E(nv,a):
    v=np.array([np.sqrt(1-nv*nv),0,nv]); vh=np.array([a*v[0],0,v[2]]); vh/=np.linalg.norm(vh)
    T1=np.array([0,1.,0]) if vh[2]<1-1e-9 else np.array([0,1.,0]); T2=np.cross(vh,T1)
    r=np.sqrt(u[:,0]); f=2*np.pi*u[:,1]; p1=r*np.cos(f); p2=r*np.sin(f); s=.5*(1+vh[2]); p2=(1-s)*np.sqrt(1-p1**2)+s*p2
    nh=p1[:,None]*T1+p2[:,None]*T2+np.sqrt(np.maximum(0,1-p1**2-p2**2))[:,None]*vh
    h=np.stack([a*nh[:,0],a*nh[:,1],np.maximum(1e-6,nh[:,2])],1); h/=np.linalg.norm(h,axis=1)[:,None]
    l=2*(h@v)[:,None]*h-v; nl=l[:,2]; ok=nl>0
    L=lambda c:np.sqrt(a*a+(1-a*a)*c*c)
    nl=np.where(ok,nl,1); g=nl*(nv+L(nv))/(nl*L(nv)+nv*L(nl))
    return np.mean(np.where(ok,g,0))
# the share of light one GGX facet bounce keeps (height-correlated Smith, white facets) by roughness and cos(view), and the
# polynomial glsl.js between() uses for what it loses. python3 ess.py (numpy)
R=np.linspace(.1,1,10); V=np.array([.05,.1,.2,.35,.5,.7,.85,1])
T=np.array([[E(v,r*r) for v in V] for r in R]); np.set_printoptions(precision=3,suppress=True); print(T)
# fit 1-E = a^p (c0 + c1 nv + c2 nv^2) + ...
A=[];b=[]
def feats(r,v):
    a=r*r
    return [a*a, a*a*v, a*a*v*v, a**3, a**3*v, a**3*v*v, a, a*v, a*v*v]
for i,r in enumerate(R):
    for j,v in enumerate(V): A.append(feats(r,v)); b.append(1-T[i,j])
A=np.array(A);b=np.array(b); w=1.0
c,*_=np.linalg.lstsq(A,b,rcond=None); print(c); e=A@c-b; print(np.abs(e).max(), np.abs(e).mean())
