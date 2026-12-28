# voice + score + the Temple's sounds, to the cut (edl.json, edl.mjs vo) -> mix.wav at -14 LUFS
import json, re, subprocess, sys, numpy as np, soundfile as sf, os
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly
SR=48000; E=json.load(open('edl.json')); T={k:v[0] for k,v in E.items()}; END=max(v[0]+v[1] for v in E.values() if isinstance(v,list) and len(v)>2); N=int((END+7)*SR)
CR=T['b10']+E.get('crash',[1.55])[0]
rng=np.random.default_rng(1)
def f(x,hz,b,o=2): return sosfilt(butter(o,hz,b,fs=SR,output='sos'),x,axis=0)
def rd(p):
    a,s=sf.read(p,always_2d=True); 
    if s!=SR: a=resample_poly(a,SR//np.gcd(SR,s),s//np.gcd(SR,s),axis=0)
    return np.repeat(a,2,1) if a.shape[1]==1 else a[:,:2]
x=np.arange(int(2.4*SR))/SR; ir=rng.normal(size=(len(x),2))*np.exp(-x*2.9)[:,None]; ir=f(f(ir,250,'high'),4800,'low'); ir/=np.sqrt((ir**2).sum(0)); rev=lambda a,g:np.stack([fftconvolve(a[:,c],ir[:,c]) for c in(0,1)],1)*g
db=lambda d:10**(d/20)
fx=np.zeros((N,2))
def put(b,a,t,g,fade=.01,wet=0):
    a=a.copy()*db(g); k=int(fade*SR); 
    if k and len(a)>2*k: a[:k]*=np.linspace(0,1,k)[:,None]; a[-k:]*=np.linspace(1,0,k)[:,None]
    if wet: r=rev(a,wet); r[:len(a)]+=a; a=r
    i=int(t*SR); j=max(0,-i); i=max(0,i); m=min(len(a)-j,N-i); 
    if m>0: b[i:i+m]+=a[j:j+m]
S='snd/'; C={n[:-4]:rd(S+n) for n in os.listdir(S) if n.endswith('.wav')}
def bed(n,shots,g):
    a=C[n]
    for s in shots:
        L=int((E[s][1]+.3)*SR); o=int(rng.integers(0,max(1,len(a)-SR))); y=np.concatenate([a]*(2+(L+o)//len(a)))[o:o+L]; put(fx,y,T[s]-.15,g,.15)
bed('wind',['a01','a03','b01','b11','d08','e06'],-14); bed('insects',['a01','a04','a05','a06','e04','e06'],-20)
bed('fire',['a02','a10','a12','a13','c04','c05','d07','e05'],-5); bed('fire',['a01','a03','a08','a09','c06','e06'],-13); bed('campfire',['a07','a08','a04','a05'],-9)
bed('crowd-court',['c11','d01','d02','d04'],-14); bed('crowd-far',['b11','b12','c03','d08','d03'],-16); bed('sparrows',['b02','b03','c03','d01','d08'],-22); bed('water',['d05'],-3); bed('water',['b06'],-13)
def cue(n,t,g,a=0,d=None,wet=.35): y=C[n][int(a*SR):(None if d is None else int((a+d)*SR))]; put(fx,y,t,g,.02,wet)
cue('footsteps',T['a04']+.1,-10,0,2.4); cue('knock',T['a05']+.55,-6,0,.5)
cue('gevini',T['a06']+1.5,-10,0,3.2,.8); cue('muchni',T['a09'],-22,0,3)
for k in (0,.13,.29,.4): cue('footsteps',T['a11']+k,-9,0,2.6)
cue('sheep',T['b06']+.1,-9,0,2.0)
cue('trumpet-set',T['b02']+.1,-7,0,6.2,.6); cue('gate-boom',T['b03']+1.2,-5); cue('gate-boom',T['b03']+3.0,-6)
cue('great-gate-open',T['b04']+.1,-3,0,5.4,.5); cue('footsteps',T['b08'],-16,0,1.6)
cue('magrefah',CR-.004,+5,0,None,.7); cue('magrefah',CR+.18,-12,0,None,1.2); cue('gate-boom',CR,+1)
for s in('b12','b13'):
    for k in (0,.09,.21,.33,.47): cue('footsteps',T[s]+k-.1,-7,0,2.7)
cue('kinnor',T['b13']+.5,-20,0,1.5)
cue('cymbal',T['c07']+.12,-3,0,4.5,.5); cue('kinnor',T['c07']+.9,-12,0,6); cue('nevel',T['c08'],-12,0,4.2); cue('choir-psalm',T['c07']+.9,-13,0,5.6,.6)
cue('trumpet-set',T['c09'],-6,0,5.6,.6); cue('crowd-prostrate',T['c10']+.2,-1,0.4,4.6); cue('crowd-prostrate',T['c11']+.5,+1,0.4,4.8)
cue('sheep',T['d02']+.6,-13,3,1.6); cue('footsteps',T['d01'],-18)
cue('great-gate-open',T['e03']+.1,-6,0,3.6,.5); cue('gate-boom',T['e04']+2.9,+1,0,None,.8); cue('keys',T['e04']+.5,-10)
# voice
D='vo/'; vo=np.zeros((N,2)); src=open('edl.mjs').read(); used=[]; last=0
for m in re.finditer(r"\{id:'(\w+)'.*?vo:\[\[(.*?)\]\]",src):
    l,o=m[2].replace("'",'').split(','); a,s=sf.read(D+l+'.wav'); a=resample_poly(a,2,1) if s==24000 else a
    t=T[m[1]]+float(o); e=t+len(a)/SR
    if t<last-.02: t=last+.12; print('late',l,round(t-T[m[1]]-float(o),2))
    last=t+len(a)/SR; used.append((l,round(t,2),round(last,2)))
    a=f(a,70,'high'); a=a+.55*f(a,(95,190),'band')+.28*f(a,4200,'high'); lv=np.sqrt(f(a*a,8,'low',1).clip(1e-9)); th=np.percentile(lv,60); a=a*np.minimum(1,(th/np.maximum(lv,1e-5))**.45); a/=np.sqrt((a[np.abs(a)>.02*np.abs(a).max()]**2).mean())
    st=np.stack([a,a],1); r=rev(st,.11); r[:len(st)]+=st; i=int(t*SR); k=min(len(r),N-i); vo[i:i+k]+=r[:k]*.115
json.dump(used,open('vo.json','w'))
sc=rd('mus/score.wav')[:N]; sc=np.pad(sc,((0,N-len(sc)),(0,0)))
env=np.sqrt(f((vo**2).mean(1),5,'low',1).clip(0)); duck=1/(1+(env/.03)**1.2*2.2); k=int(.12*SR); duck=np.convolve(duck,np.ones(k)/k,'same')[:,None]
mix=vo*1.0+sc*.72*duck+fx*.34*(.25+.75*duck)
g=np.ones(N); a=int((END+2.5)*SR); g[a:]=np.linspace(1,0,N-a)**1.5; mix*=g[:,None]
mix=np.tanh(mix*1.15)/1.15; sf.write('premix.wav',mix,SR)
j=subprocess.run(['ffmpeg','-hide_banner','-i','premix.wav','-af','loudnorm=I=-14:TP=-1.2:LRA=14:print_format=json','-f','null','-'],capture_output=True,text=True).stderr; q=json.loads(j[j.rindex('{'):])
subprocess.run(['ffmpeg','-v','error','-y','-i','premix.wav','-af',f"loudnorm=I=-14:TP=-1.2:LRA=14:measured_I={q['input_i']}:measured_TP={q['input_tp']}:measured_LRA={q['input_lra']}:measured_thresh={q['input_thresh']}:offset={q['target_offset']}:linear=true",'-ar','48000','mix.wav'],check=True)
print({k:q[k] for k in('input_i','input_tp','input_lra')}); 
for l,a,b in used: print(l,a,b,end=' | ')
r=lambda x,t0,t1:20*np.log10(np.sqrt((x[int(t0*SR):int(t1*SR)]**2).mean())+1e-9)
print('\nvoice over bed (dB):',[ (l,round(r(vo,a,b)-r(mix-vo,a,b),1)) for l,a,b in used])
