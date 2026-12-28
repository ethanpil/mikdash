# calm.py id frame[,frame...] [span] : a step in the light at `frame` (the app renews its reflections at once) is spread over span frames each side.
# The step is measured as a soft map of gains between the frames before and after it, so moving things keep their edges. Originals: frames/<id>/raw/
import sys,os,shutil,numpy as np; from PIL import Image,ImageFilter
k=sys.argv[1]; at=[int(x) for x in sys.argv[2].split(',')]; S=int(sys.argv[3]) if len(sys.argv)>3 else 12; D=f'frames/{k}/'; os.makedirs(D+'raw',exist_ok=True); n=len([x for x in os.listdir(D) if x.endswith('.jpg')])
P=lambda i:D+f'{i:04d}.jpg'
for i in range(n):
    if not os.path.exists(D+f'raw/{i:04d}.jpg'): shutil.copy(P(i),D+f'raw/{i:04d}.jpg')
def soft(i): im=Image.open(D+f'raw/{i:04d}.jpg').convert('RGB').resize((192,80),Image.BOX).filter(ImageFilter.GaussianBlur(3.5)); return np.asarray(im,float)+6
G={}
for a in at:
    R=np.clip(np.log(soft(a)/soft(a-1)),-1.2,1.2)
    for j in range(-S,S):
        i=a+j
        if 0<=i<n: u=(j+S+.5)/(2*S); e=u*u*(3-2*u); G[i]=G.get(i,0)+R*(e if j<0 else e-1)
for i,g in G.items():
    im=np.asarray(Image.open(D+f'raw/{i:04d}.jpg').convert('RGB'),float); m=np.stack([np.asarray(Image.fromarray(g[...,c].astype('float32')).resize((im.shape[1],im.shape[0]),Image.BICUBIC)) for c in range(3)],2)
    y=(im+6)*np.exp(m)-6; y=np.where(y>235,235+20*np.tanh((y-235)/20),y) if g.max()>0 else y; Image.fromarray(np.clip(y,0,255).astype('uint8')).save(P(i),quality=96)
print(k,'calmed',len(G),'frames')
