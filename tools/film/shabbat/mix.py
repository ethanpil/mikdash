# voice + score + the Temple's sounds, to the cut (edl.json, edl.mjs vo) -> mix.wav at -14 LUFS
import json, re, subprocess, sys, numpy as np, soundfile as sf, os
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly
SR=48000; E=json.load(open('edl.json')); T={k:v[0] for k,v in E.items()}; END=max(v[0]+v[1] for v in E.values() if isinstance(v,list) and len(v)>2); N=int((END+7)*SR)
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
bed('wind',['p01','p07','u02','v03'],-14); bed('insects',['q01','q04','v02','v03'],-20)
bed('fire',['p05','p09','q01','q05','q07','s04','t05','u04','v02'],-5); bed('fire',['q06','r08','v03','r07'],-12); bed('campfire',['p02','q03'],-12)
bed('crowd-court',['r11'],-14); bed('crowd-far',['p01','p07','s03','t06','u01'],-15); bed('sparrows',['r01','p03','r06','t06','u01'],-22); bed('water',['p03'],-16)
def cue(n,t,g,a=0,d=None,wet=.35): y=C[n][int(a*SR):(None if d is None else int((a+d)*SR))]; put(fx,y,t,g,.02,wet)
cue('footsteps',T['p02']+.2,-16,0,2); cue('trumpet-set',T['p06']+.0,-6,0,5.0,.7); cue('trumpet-set',T['p08']+.0,-6,0,4.6,.8)
cue('keys',T['q03']+1.2,-7); cue('gate-boom',T['q03']+.2,-13,0,1.5); cue('shalom-call',T['q04']+1.7,-8,0,3,.7); cue('footsteps',T['q04']+.2,-14,0,2.5)
for k in (0,.12,.27,.41): cue('footsteps',T['q06']+k-.1,-8,0,2.6)
cue('trumpet-set',T['r01']-.1,-7,0,5.4,.6); cue('gate-boom',T['r01']+1.9,-6); cue('great-gate-open',T['r02']+.1,-4,0,5.2,.5)
cue('cymbal',T['r09']+.05,-3,0,4.5,.5); cue('kinnor',T['r09']+.8,-12,0,6); cue('nevel',T['r10'],-12,0,3.8); cue('choir-psalm',T['r09']+.8,-13,0,5.4,.6)
cue('trumpet-tekiah',T['r11']-.4,-7,0,3,.6); cue('crowd-prostrate',T['r11']+.6,+0,0.4,4.4)
cue('sheep',T['s01']+.5,-10,0,2.0); cue('sheep',T['s01']+2.1,-15,3,1.4); cue('footsteps',T['s03'],-13,0,2.7); cue('fire',T['s04']+1.0,-3,2,1.4)
cue('cymbal',T['s05']+.1,-4,0,4.2,.5); cue('kinnor',T['s05']+.8,-12,0,6); cue('nevel',T['s06'],-13,0,4); cue('trumpet-set',T['s07']+.0,-7,0,3.6,.6)
cue('footsteps',T['t01'],-13,0,3); cue('great-gate-open',T['v01']+.4,-6,0,3.8,.5); cue('gate-boom',T['v01']+3.6,0,0,None,.8)
cue('trumpet-tekiah',T['u06']-.2,-10,0,2.6,.6); cue('cymbal',T['u06']+.1,-4,0,4.4,.5); cue('kinnor',T['u06']+.6,-13,0,4)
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
