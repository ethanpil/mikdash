import re, json, numpy as np, soundfile as sf, sys
from kokoro_onnx import Kokoro
k=Kokoro('kokoro-v1.0.onnx','voices-v1.0.bin')
V=k.get_voice_style
MIX={'geolew':0.5*V('bm_george')+0.5*V('bm_lewis'),'geoonyx':0.55*V('bm_george')+0.45*V('am_onyx'),'george':V('bm_george')}
PH={'Mikdash':'mikdˈɑːʃ','Barkai':'bɑːɹkˈaɪ','magrefah':'mˌæɡɹɛfˈɑː','Nikanor':'nˌikɑːnˈɔː','Menorah':'mənˈɔːɹə','Levites':'lˈiːvaɪts','Musaf':'muːsˈɑːf','Shabbat':'ʃəbˈæt',"Ha'azinu":'hˌɑːzˈiːnuː'}
def ph(t):
    parts=re.split('('+'|'.join(PH)+')',t); return re.sub(r'\s+',' ',' '.join(PH[p] if p in PH else k.tokenizer.phonemize(p,'en-gb') for p in parts if p.strip())).replace(' .','.').replace(' ,',',').replace(' ?','?').replace(' !','!').strip()
L=json.load(open('lines.json'))
which=sys.argv[1]; out=sys.argv[2]
import os; os.makedirs(out,exist_ok=True); D={}
for id,t,sp in L:
    a,sr=k.create(ph(t),voice=MIX[which],speed=sp,is_phonemes=True); nz=np.where(np.abs(a)>0.01)[0]; a=a[max(0,nz[0]-600):nz[-1]+3000]
    sf.write(f'{out}/{id}.wav',a,sr); D[id]=round(len(a)/sr,2)
json.dump(D,open(f'{out}/dur.json','w')); print(which,round(sum(D.values()),1),D)
