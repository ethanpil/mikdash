# lays re-rendered parts over the full frame (linear EXR), feathered at their edges
import OpenEXR,numpy as np,sys
def rd(p):
    f=OpenEXR.File(p)
    for q in f.parts:
        for k,v in q.channels.items():
            if 'Combined' in k: return v.pixels[...,:3].astype(np.float32)
A=rd(sys.argv[1]);h,w=A.shape[:2]
for i,b in enumerate(sys.argv[3].split(';')):
    x0,x1,y0,y1=[float(v) for v in b.split(',')];p=rd(sys.argv[4]+'_%d.exr'%i);ph,pw=p.shape[:2];X=int(round(x0*w));Y=int(round(h*(1-y1)));best=None
    for dy in(-1,0,1): # Blender rounds a border's pixels its own way: find the shift that fits
        for dx in(-1,0,1):
            yy,xx=Y+dy,X+dx
            if yy<0 or xx<0 or yy+ph>h or xx+pw>w: continue
            e=np.abs(np.log1p(A[yy:yy+ph,xx:xx+pw])-np.log1p(p)).mean()
            if best is None or e<best[0]: best=(e,yy,xx)
    e,yy,xx=best;print(i,best,p.shape);m=np.ones((ph,pw),np.float32);r=8
    for k in range(r):
        f=(k+1)/(r+1)
        if yy+k>0 : m[k]=np.minimum(m[k],f)
        if yy+ph<h: m[ph-1-k]=np.minimum(m[ph-1-k],f)
        m[:,k]=np.minimum(m[:,k],f);m[:,pw-1-k]=np.minimum(m[:,pw-1-k],f)
    A[yy:yy+ph,xx:xx+pw]=A[yy:yy+ph,xx:xx+pw]*(1-m[...,None])+p*m[...,None]
OpenEXR.File({'compression':OpenEXR.ZIP_COMPRESSION,'type':OpenEXR.scanlineimage},{'ViewLayer.Combined.R':A[...,0].copy(),'ViewLayer.Combined.G':A[...,1].copy(),'ViewLayer.Combined.B':A[...,2].copy()}).write(sys.argv[2])
