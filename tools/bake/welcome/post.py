# the picture from the render: air between us and the hills, tone, colour, sharpening
import OpenEXR,numpy as np,sys,math
from PIL import Image
a=sys.argv;f=OpenEXR.File(a[1]);ch={k:v for p_ in f.parts for k,v in p_.channels.items()};W=dict(x.split('=') for x in a[3:])
if len(sys.argv)>3 and W.get('ls'): print(list(ch))
key=[k for k in ch if 'Combined' in k][0];I=ch[key].pixels[...,:3].astype(np.float32) if ch[key].pixels.ndim==3 else np.stack([ch['ViewLayer.Combined.'+c].pixels for c in 'RGB'],-1).astype(np.float32);zk=[k for k in ch if 'Depth' in k or k.endswith('.Z')];Z=ch[zk[0]].pixels.astype(np.float32) if zk else np.zeros(I.shape[:2],np.float32);Z=Z if Z.ndim==2 else Z[...,0]
if W.get('z'):
    f2=OpenEXR.File(W['z']);c2={k:v for p_ in f2.parts for k,v in p_.channels.items()};k2=[k for k in c2 if 'Depth' in k][0];Z=c2[k2].pixels.astype(np.float32);Z=Z if Z.ndim==2 else Z[...,0]
    if Z.shape!=I.shape[:2]: Z=np.asarray(Image.fromarray(Z).resize((I.shape[1],I.shape[0]),Image.NEAREST))
sky=Z>25000;Z=np.where(sky,0,Z)
hz=1-np.exp(-np.maximum(Z-250,0)/float(W.get('air',5200)));hz=hz*.80;air=np.array([.62,.72,.86],np.float32)*float(W.get('airl',.9));I=I*(1-hz[...,None])+air*hz[...,None]
g=sky.astype(np.float32)
if W.get('smoke'): # the smoke in front of the sky keeps its own light: x of the column's sides, as fractions
    a0,a1=[float(v) for v in W['smoke'].split(',')];x=np.arange(I.shape[1])/I.shape[1];g=g*(1-np.clip(np.minimum(x-a0,a1-x)/.006+1,0,1))[None,:]
I=I*(1+g[...,None]*(np.array([.93,1.0,1.10],np.float32)*float(W.get('sky',1.35))-1));ev=float(W.get('ev',0));I=I*2**ev*np.array([1.03,1.0,.95],np.float32)
def curve(x): # filmic: a little toe, long shoulder
    A,B,C,D,E,F=.22,.30,.10,.20,.01,.30;g=lambda v:(v*(A*v+C*B)+D*E)/(v*(A*v+B)+D*F)-E/F;return g(x*1.9)/g(9.0)
L=(I*[.2126,.7152,.0722]).sum(-1,keepdims=True);I=np.maximum(0,L+(I-L)*float(W.get('sat',1.18)));O=np.clip(curve(I),0,1)
s=np.where(O<=.0031308,O*12.92,1.055*np.power(np.maximum(O,1e-6),1/2.4)-.055);s=np.clip(s+float(W.get('con',.10))*(s-.5)*(1-(2*s-1)**2),0,1)
im=Image.fromarray((s*255+.5).astype(np.uint8))
from PIL import ImageFilter
if W.get('size'): im=im.resize(tuple(int(v) for v in W['size'].split('x')),Image.LANCZOS)
im.filter(ImageFilter.UnsharpMask(1.2,int(W.get('sh',45)),2)).save(a[2],quality=92)
