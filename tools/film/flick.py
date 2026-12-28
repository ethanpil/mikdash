# flick.py ids: frame-to-frame jumps that stand out from their neighbours (pops, cuts inside a shot)
import sys,numpy as np; from PIL import Image; from concurrent.futures import ThreadPoolExecutor; import os
for k in sys.argv[1:]:
    n=int(open(f'frames/{k}/done').read()); 
    def g(i): im=Image.open(f'frames/{k}/{i:04d}.jpg'); im.draft('RGB',(480,201)); return np.asarray(im.convert('RGB').resize((240,100)),float)
    f=[g(i) for i in range(n)]; d=np.array([np.abs(f[i+1]-f[i]).mean() for i in range(n-1)]); m=np.array([x.mean() for x in f]); med=np.array([np.median(d[max(0,i-4):i+5]) for i in range(len(d))])
    print(k,n,'motion %.1f'%d.mean(),'mean %.0f..%.0f'%(m.min(),m.max()),'pops',[(i+1,round(d[i],1),round(med[i],1)) for i in range(len(d)) if d[i]>2*med[i]+1.0][:8])
