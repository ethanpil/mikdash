# The score, written to the cut: times come from edl.json ({id:[start,len]}). MIDI -> fluidsynth, plus synthesized booms, brass "braams" and risers.
import json, subprocess, sys, numpy as np, soundfile as sf, mido
from scipy.signal import fftconvolve, butter, sosfilt
OUT=sys.argv[1]; E=json.load(open('edl.json')); T={k:v[0] for k,v in E.items()}; END=max(v[0]+v[1] for v in E.values() if len(v)>2); SR=48000
rng=np.random.default_rng(3); ev=[]
P=dict(vln=48,slow=49,trem=44,vc=42,cb=43,pizz=45,harp=46,timp=47,choir=52,ooh=53,horn=60,brass=61,tbn=57,tuba=58,tpt=56,eh=69,shak=77,pad=89,taiko=116,bell=14,vla=41,cl=71,fl=73,ob=68,gtr=24,vn=40)
CH={k:(i if i<9 else i+1)+ (0) for i,k in enumerate(list(P)[:15])}
CH2={k:i if i<9 else i+1 for i,k in enumerate(list(P)[15:])}
def n(ins,t,d,p,v=90,h=.012):
    for q in (p if isinstance(p,(list,tuple)) else [p]): ev.append((ins,max(0,t+rng.normal(0,h)),max(.05,d),int(q),int(np.clip(v+rng.normal(0,4),1,127))))
# D hijaz: D Eb F# G A Bb C
D=38
def drone(t,d,v=60): n('cb',t,d,[D-12,D],v); n('pad',t,d,[D,D+7,D+12],v-12)
def ost(t0,t1,bpm,roots,v0=60,v1=95,ins=('vc','vla'),oct=0):
    s=60/bpm/4; i=0; t=t0
    pat=[0,0,12,0,0,13,12,0,0,0,12,0,16,0,13,12]
    while t<t1-.02:
        r=roots[int((t-t0)/(t1-t0)*len(roots))]; u=(t-t0)/(t1-t0); v=v0+(v1-v0)*u+(14 if i%4==0 else 0)
        k=pat[i%16]; k={16:(16 if r==D else 15)}.get(k,k); k={13:(13 if r==D else 14)}.get(k,k)
        n(ins[0],t,s*.9,r+k+oct,v,.004); 
        if len(ins)>1: n(ins[1],t,s*.9,r+k+12+oct,v-12,.004)
        i+=1; t+=s
def taik(t0,t1,bpm,v0=70,v1=120,dense=1):
    s=60/bpm/4; i=0; t=t0; pat=[1,0,0,.5,.8,0,.4,0,1,0,.5,.5,.9,0,.6,.4]
    while t<t1-.02:
        a=pat[i%16]*(1 if dense else (i%8==0)); u=(t-t0)/(t1-t0); v=(v0+(v1-v0)*u)
        if a: n('taiko',t,.4,[36,43] if a>.85 else [48 if a<.6 else 41],v*(.55+.45*a),.006)
        if a>.95: n('timp',t,.5,D,v*.8,.006)
        i+=1; t+=s
def hit(t,v=120): n('taiko',t,1.2,[31,36,43],v,0); n('timp',t,1.5,[D,D+12],v,0); n('tuba',t,1.6,D-0,v-8,0); n('tbn',t,1.4,[D+12,D+19],v-10,0)
def chord(t,d,notes,v=85,choir=True,br=True):
    n('slow',t,d,notes,v); n('cb',t,d,[notes[0]-12],v); n('vln',t,d,[x+12 for x in notes[1:]],v-8)
    if choir: n('choir',t,d,[x+12 for x in notes[1:]],v)
    if br: n('horn',t,d,notes[1:],v-4); n('tbn',t,d,notes[:2],v-6)
def mel(ins,t,seq,v=90,tr=0):
    for p,d in seq:
        if p is not None: n(ins,t,d*1.02,p+tr,v,.01)
        t+=d
    return t

# "Sheyibaneh Beit HaMikdash", Israel Schorr (1886-1935): the notes and chords of the lead sheet of the Israeli Ministry of Education
# (sheyibane.pdf, p. 18), a tone up, in D freygish. (degree in semitones over C4, eighths)
A1=[(0,1),(4,1),(4,1),(4,1),(4,2),(4,1.5),(4,.5),(5,1),(5,1),(5,1),(5,1),(5,2),(5,1.5),(5,.5),(5,1),(4,1),(5,1),(5,.5),(4,.5),(5,1),(8,1),(7,1),(5,1),(4,6)]
A2=[(0,1),(4,1),(4,1),(4,1),(4,2),(4,1.5),(4,.5),(5,1),(5,1),(5,1),(5,1),(5,2),(5,2),(5,1),(-2,1),(0,1),(1,1),(4,1),(5,1),(4,1),(1,1),(0,6)]
B=[(8,1),(12,1),(12,1),(12,1),(12,2),(12,1.5),(12,.5),(10,1),(10,1),(10,1),(10,1),(10,2),(10,1.5),(10,.5),(8,1),(7,1),(8,1),(8,.5),(7,.5),(8,1),(12,1),(10,1),(8,1),(7,6)]
IN=[(7,6),(10,2),(8,4),(5,4),(10,4),(5,2),(10,2),(7,6)]
PK={'A1':[0,0],'A2':[0,0],'B':[8,8],'IN':[12,12,10,12]}; PH=dict(A1=A1,A2=A2,B=B,IN=IN)
CA=[[38,57,62,66],[39,58,63,67],[36,55,60,63],[38,57,62,66]]; CB=[[34,58,62,65],[41,57,60,65],[31,55,58,62],[38,57,62,66]]
def phr(k,t,bar,leads,style='harp',v=62,pick=True,hold=0,soft=1):
    e=bar/8; ch=CB if k=='B' else CA; seq=PH[k]
    for q,(ins,oc,vel) in enumerate(leads):
        if pick:
            p=PK[k]; u=e/2
            for a,x in enumerate(p): n(ins,t-(len(p)-a)*u,u*.9,62+x+oc,vel-10,.006)
        x=t
        for m,(d,l) in enumerate(seq):
            beat=round((x-t)/e,3); last=m==len(seq)-1
            n(ins,x,l*e*(.97 if l>1 else .92)+(hold if last else 0),62+d+oc,vel+(7 if beat%8==0 else 3 if beat%4==0 else 0)+min(6,max(-4,d-4)),.007); x+=l*e
    for b,c in enumerate(ch):
        x=t+b*bar; h=hold if b==3 else 0
        if 'pad' in style: n('slow',x,bar*1.03+h,c[1:],v-6); n('cb',x,bar*1.0+h,c[0],v-8)
        if 'harp' in style:
            ar=[c[0]+12,c[1],c[2],c[3],c[1]+12,c[3],c[2],c[1]]
            for z,p in enumerate(ar): n('harp',x+z*e,e*2.4,p,v+(8 if z==0 else 0))
        if 'gtr' in style:
            for z,p in enumerate([c[0]+12,c[2],c[3],c[2],c[1],c[2],c[3],c[2]]): n('gtr',x+z*e,e*1.6,p,v+4+(8 if z%4==0 else 0))
        if 'pizz' in style:
            for z in range(4): n('pizz',x+z*2*e,e,[c[0]] if z%2==0 else c[1:],v+(12 if z%2==0 else 0)); 
            n('cb',x,e*1.6,c[0],v-4); n('cb',x+4*e,e*1.6,c[0]+(7 if b!=1 else 0),v-10)
        if 'run' in style:
            for z in range(16): n('vc',x+z*e/2,e*.45,c[0]+(12 if z%4 in(2,) else 0),v+4+(12 if z%4==0 else 0),.004); n('vla',x+z*e/2,e*.45,c[1+(z%3)],v-10,.004)
        if 'tutti' in style: n('horn',x,bar*1.02+h,c[1:],v); n('vln',x,bar*1.02+h,[p+12 for p in c[1:]],v-6); n('tuba',x,bar+h,c[0],v-10); n('timp',x,.8,38 if b in(0,3) else c[0] if c[0]>=36 else c[0]+12,v-4)
        if 'drum' in style: perc.extend([(x+z*e,g*soft) for z,g in ((0,1),(2,.35),(3,.45),(4,.75),(6,.4),(7,.3))])
perc=[];booms=[];braams=[];risers=[]

# Friday: the city races the sun
t=.5; b=(T['p06']-t)/8; phr('A1',t,b,[('cl',12,90),('vn',12,56)],'pizz gtr drum',68,True,0,.8); phr('A2',t+4*b,b,[('vn',12,94),('fl',24,66)],'pizz gtr drum',72,True,0,.9); booms.append((.05,.4))
t=T['p06']; b=(T['p09']-t)/4; booms.append((t,.4)); phr('B',t,b,[('vc',0,84),('ooh',0,58)],'pad harp',54); n('trem',T['p08'],4.0,[62,69],60); risers.append((T['p09']-2.2,2.2,.45))
# the title
t=T['p09']; booms.append((t,.8)); phr('IN',t,1.32,[('horn',0,100),('vln',12,92),('tpt',0,76)],'tutti pad',86,True,.6)
# Friday night: a lullaby for the lamps; then the keys, the ashes, the run
t=T['q01']; b=(T['q03']-t-.2)/4; phr('A1',t+.2,b,[('fl',12,74),('cl',0,50)],'harp pad',52)
t=T['q03']; b=(T['r01']-t)/8; phr('A2',t,b,[('vc',-12,84),('cl',0,52)],'pad gtr',52); phr('B',t+4*b,b,[('vn',0,86),('vc',-12,76)],'pad gtr drum',62,True,0,.6); booms+=[(T['q05'],.3),(T['q06'],.4)]; risers.append((T['r01']-1.8,1.8,.4))
# the gates, the doors, the light
t=T['r01']; b=(T['r04']-t)/4; phr('A1',t,b,[('vln',12,90),('horn',0,86),('ob',0,70)],'gtr pad drum',68,True,0,.7); booms+=[(t,.5),(T['r02'],.8)]; n('horn',T['r02'],4.4,[62,66,69],84); n('timp',T['r02'],1.5,38,90)
t=T['r04']; b=(T['r06']-t)/4; phr('A2',t,b,[('ob',0,78),('harp',24,56)],'harp pad',54)
# the High Priest
t=T['r06']; b=(T['r08']-t)/4; booms.append((t,.45)); phr('B',t,b,[('vln',12,84),('horn',0,78),('ooh',0,66)],'harp pad',62); risers.append((T['r08']-1.5,1.5,.35))
# wine and song
t=T['r08']; b=(T['s01']-t)/8; booms.append((T['r09'],.8)); phr('A1',t,b,[('vln',12,98),('horn',0,90),('fl',24,74),('choir',0,72)],'harp tutti drum',80); phr('A2',t+4*b,b,[('vln',12,100),('horn',0,94),('cl',12,78),('choir',0,78)],'harp tutti drum',84); booms.append((T['r11']+1.2,.5))
# musaf: a dance, then the song of Moses in full voice
t=T['s01']; b=(T['s05']-t)/8; phr('A1',t,b,[('cl',12,94),('vn',12,60)],'pizz gtr drum',70); phr('A2',t+4*b,b,[('vn',12,96),('fl',24,70)],'pizz gtr drum',74); risers.append((T['s05']-1.4,1.4,.35))
t=T['s05']; b=(T['t01']-t)/4; booms.append((t,.8)); phr('B',t,b,[('vln',12,100),('horn',0,94),('fl',24,74),('choir',0,80)],'harp tutti drum',84)
# the golden table
t=T['t01']; b=(T['t04']-t)/8; phr('A1',t,b,[('ooh',12,74),('harp',24,66)],'harp pad',56); phr('A2',t+4*b,b,[('vln',12,82),('ooh',0,66),('harp',24,60)],'harp pad gtr',60); booms.append((T['t03'],.45))
t=T['t04']; b=(T['u01']-t)/8; phr('B',t,b,[('fl',12,76),('vc',0,66)],'harp pad',54); phr('A2',t+4*b,b,[('ob',12,78),('vn',12,60)],'gtr pizz pad',60)
# the long afternoon
t=T['u01']; b=(T['u06']-t)/8; phr('A1',t,b,[('cl',12,94),('vn',12,60)],'pizz gtr drum',70); phr('B',t+4*b,b,[('vln',12,94),('cl',12,86),('fl',24,72)],'pizz gtr pad drum',76); booms+=[(T['u02'],.4)]; risers.append((T['u06']-1.6,1.6,.4))
t=T['u06']; booms.append((t,.8)); phr('IN',t,(T['v01']-t)/4,[('vln',12,100),('horn',0,98),('tpt',0,74),('choir',0,80)],'tutti pad',88,True,.3)
# the doors, the night, and the last phrase
t=T['v01']; b=(T['v03']-t)/4; phr('A1',t,b,[('vc',0,82),('harp',24,58)],'harp pad',50); booms.append((T['v01']+3.6,.6)); risers.append((T['v03']-1.6,1.6,.4))
t=T['v03']; booms.append((t,.7)); phr('A2',t,2.1,[('vln',12,100),('horn',0,98),('vc',0,84),('choir',0,72)],'harp tutti pad',82,True,4.4); booms.append((t+6.3,.7)); n('timp',t+6.3,2,38,96)
# ---- render
def render(names,ch,out):
    m=mido.MidiFile(ticks_per_beat=960); tr=mido.MidiTrack(); m.tracks.append(tr); L=[]
    for k in names:
        L.append((0,0,mido.Message('program_change',channel=ch[k],program=P[k]))); L.append((0,0,mido.Message('control_change',channel=ch[k],control=91,value=0)))
    pan=dict(vln=40,vla=70,vc=84,cb=90,cl=52,fl=74,ob=68,gtr=44,vn=46,horn=48,tpt=72,tbn=80,tuba=78,harp=36,eh=60,choir=64,taiko=64,timp=58)
    for k in names: L.append((0,0,mido.Message('control_change',channel=ch[k],control=10,value=pan.get(k,64))))
    for ins,t,d,p,v in ev:
        if ins in names: L.append((t,2,mido.Message('note_on',channel=ch[ins],note=p,velocity=v))); L.append((t+d,1,mido.Message('note_off',channel=ch[ins],note=p)))
    L.sort(key=lambda x:(x[0],x[1])); last=0
    for t,_,msg in L: k=round(t*1920); tr.append(msg.copy(time=k-last)); last=k
    m.save(out+'.mid'); subprocess.run(['fluidsynth','-ni','-q','-g','0.35','-r',str(SR),'-R','0','-C','0','-F',out+'.wav','/usr/share/sounds/sf2/FluidR3_GM.sf2',out+'.mid'],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    a,_=sf.read(out+'.wav'); return a
N=int((END+7)*SR); mix=np.zeros((N,2)); wet=np.zeros((N,2))
def add(a,t,g,w=.3):
    i=int(t*SR); a=a if a.ndim==2 else np.stack([a,a],1); k=min(len(a),N-i); 
    if k>0: mix[i:i+k]+=a[:k]*g; wet[i:i+k]+=a[:k]*g*w
G=dict(cl=1.25,fl=1.15,ob=1.0,gtr=1.15,vn=1.1,vln=.9,slow=.9,trem=.9,vc=1.25,cb=1.1,pizz=1,harp=1.0,timp=1.2,choir=1.15,ooh=1.0,horn=1.15,brass=1,tbn=1.0,tuba=1.0,tpt=.7,eh=1.0,shak=.8,pad=.7,taiko=1.5,bell=.6,vla=.9)
W=dict(cl=.5,fl=.55,ob=.5,vn=.5,gtr=.35,taiko=.35,timp=.35,choir=.7,eh=.6,harp=.5,horn=.5,tpt=.5)
for k in P:
    if any(e[0]==k for e in ev): a=render([k],{k:0},f'{OUT}/st_{k}'); add(a,0,G[k],W.get(k,.4))
def lp(x,f,o=2): return sosfilt(butter(o,f,'low',fs=SR,output='sos'),x,axis=0)
def hp(x,f,o=2): return sosfilt(butter(o,f,'high',fs=SR,output='sos'),x,axis=0)
for t,g in perc:
    x=np.arange(int(.35*SR))/SR; t=t+rng.normal(0,.005)
    if g>.7: add(np.sin(2*np.pi*(78+40*np.exp(-x*40))*x)*np.exp(-x*13)*.9+lp(hp(rng.normal(size=len(x)),300),1800)*np.exp(-x*60)*.5,t,.13*g,.3)
    else: add(hp(rng.normal(size=len(x)),5200)*np.exp(-x*46),t,.055*g,.2)
for t,g in booms:
    x=np.arange(int(2.6*SR))/SR; f=34+52*np.exp(-x*9); b=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-x*2.1)+.35*lp(rng.normal(size=len(x)),420)*np.exp(-x*7)*3; add(np.tanh(b*1.6),t,.42*g,.25)
for t,d,r,g in braams:
    x=np.arange(int((d+1.2)*SR))/SR; o=np.zeros((len(x),2)); f0=440*2**((r-69)/12)
    for m in (1,2,3,1.5):
        for c in range(2):
            for dt in (-.006,.0,.007): ph=(x*f0*m*(1+dt*(1 if c else -1))+rng.random())%1; o[:,c]+=(2*ph-1)/m
    env=np.minimum(1,x/.05)*np.where(x<d,1-.35*x/d,.65*np.exp(-(x-d)*4)); o=np.tanh(lp(o*.5,900+0*g,2)*1.8)*env[:,None]; add(o,t,.17*g,.5)
for t,d,g in risers:
    k=int(d*SR); x=np.linspace(0,1,k); w=hp(rng.normal(size=(k,2)),900)*.5; s=np.sin(2*np.pi*np.cumsum(120*2**(x*3))/SR)[:,None]*.25; add((w+s)*(x**3)[:,None],t,.17*g,.35)
x=np.arange(int(3.2*SR))/SR; ir=rng.normal(size=(len(x),2))*np.exp(-x*2.1)[:,None]; ir=lp(hp(ir,180),5200); ir[:int(.018*SR)]=0; ir/=np.sqrt((ir**2).sum(0))
rv=np.stack([fftconvolve(wet[:,c],ir[:,c])[:N] for c in (0,1)],1); y=hp(mix+rv*.8,28)
# the silence before the shovel lands
def gate(a,b,lo=.05):
    g=np.ones(N); i,j=int(a*SR),int(b*SR); r=int(.12*SR); g[i:j]=lo; g[i-r:i]=np.linspace(1,lo,r); g[j:j+r//3]=np.linspace(lo,1,r//3); return g[:,None]
SH=y
SH=np.tanh(SH/np.percentile(np.abs(SH),99.9)*.8)*.85
sf.write(f'{OUT}/score.wav',SH,SR); print('score',round(len(SH)/SR,1))
