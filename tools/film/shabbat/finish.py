# finish.py [ids...|all] : grade + titles, one graded clip per shot (fin/<id>.mp4); finish.py join : the film
import json,sys,os,subprocess
from PIL import Image,ImageDraw,ImageFont,ImageFilter
from concurrent.futures import ThreadPoolExecutor
E=json.load(open('edl.json')); ids=[k for k,v in E.items() if len(v)>3]; W,H=1920,804; F='fonts/'; GOLD=(236,196,118); IV=(250,244,232)
ZZ=json.load(open('z.json')); Z={}; DAY=NIGHT_H=0
def use(d):
    global Z,DAY,NIGHT_H; Z=ZZ[d]; DAY=(Z['sunset']-Z['sunrise'])/12; NIGHT_H=(1440-DAY*12)/12
FR=[(0,''),(.25,'¼'),(1/3,'⅓'),(.5,'½'),(2/3,'⅔'),(.75,'¾'),(1,'')]
def zman(m,quarters=False,day=None):
    if day: use(day)
    if abs(m-Z['sunset'])<9: return 'JUST BEFORE SUNSET' if m<Z['sunset'] else 'AT SUNSET'
    # # the hour in sha'ot zmaniyot from the nearest turn of the day
    if m<Z['alot']-100: a,s,n,u='AFTER',Z['midnight']-1440,'MIDNIGHT',NIGHT_H
    elif m<Z['alot']: a,s,n,u='BEFORE',Z['alot'],'DAWN',NIGHT_H
    elif m<Z['alot']+15: return 'AT DAWN'
    elif m<Z['sunrise']: a,s,n,u='BEFORE',Z['sunrise'],'SUNRISE',NIGHT_H
    elif m<Z['chatzot']: a,s,n,u='AFTER',Z['sunrise'],'SUNRISE',DAY
    elif m>Z['sunset']-65 and m<Z['sunset']: a,s,n,u='BEFORE',Z['sunset'],'SUNSET',DAY
    elif m<Z['sunset']: a,s,n,u='AFTER',Z['chatzot'],'MIDDAY',DAY
    elif abs(m-Z['tzeit'])<4: return 'AT NIGHTFALL'
    elif m<Z['midnight']-60: a,s,n,u='AFTER',Z['sunset'],'SUNSET',NIGHT_H
    else: a,s,n,u='BEFORE',Z['midnight'],'MIDNIGHT',NIGHT_H
    h=abs(m-s)/u
    if h<.2: return f'JUST {a} {n}'
    w=int(h); x,c=min([q for q in FR if not quarters or q[1] not in('⅓','⅔')],key=lambda q:abs(q[0]-(h-w))); w+=int(x==1)
    return f"{w or ''}{c} {'HOUR' if w+(x%1)<=1 else 'HOURS'} {a} {n}"
clock=lambda m:zman(m,True)
def spaced(d,x,y,s,f,fill,sp,center=False):
    THIRD={'⅓':'1','⅔':'2'}; small=ImageFont.truetype(f.path,round(f.size*.56)); w3=lambda c:d.textlength(THIRD[c],font=small)+d.textlength('3',font=small)+f.size*.16
    wd=lambda c:w3(c) if c in THIRD else d.textlength(c,font=f)
    w=sum(wd(c)+sp for c in s)-sp
    if center: x-=w/2
    base=y+f.getmetrics()[0]; cap=f.size*.70
    for c in s:
        if c in THIRD: # Cinzel has no thirds: built from its own figures
            a=d.textlength(THIRD[c],font=small); d.text((x,base-cap+small.size*.70),THIRD[c],font=small,fill=fill,anchor='ls'); d.line([(x+a-f.size*.06,base),(x+a+f.size*.22,base-cap)],fill=fill,width=max(2,round(f.size*.045))); d.text((x+a+f.size*.16,base),'3',font=small,fill=fill,anchor='ls')
        else: d.text((x,y),c,font=f,fill=fill)
        x+=wd(c)+sp
    return w
def shadow(im,r=9,k=1.0):
    a=im.split()[3]; s=Image.new('RGBA',im.size,(0,0,0,0)); b=a.filter(ImageFilter.GaussianBlur(r)).point(lambda v:min(255,int(v*2.2*k))); s.putalpha(b); return Image.alpha_composite(s,im)
def title(t,name,p):
    im=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(im); a=ImageFont.truetype(F+'Cinzel.ttf',50); b=ImageFont.truetype(F+'CinzelR.ttf',31)
    y=H-172; w=spaced(d,96,y+6,t,a,GOLD+(255,),2.5); d.rectangle([98,y+76,98+110,y+77],fill=GOLD+(220,)); spaced(d,97,y+90,name.upper(),b,IV+(255,),4); shadow(im).save(p)
def main(p):
    im=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(im); a=ImageFont.truetype(F+'CinzelR.ttf',40); b=ImageFont.truetype(F+'Cinzel.ttf',108)
    spaced(d,W/2,H/2-120,'SHABBAT IN THE',a,GOLD+(255,),16,True); spaced(d,W/2,H/2-62,'MIKDASH',b,IV+(255,),30,True); spaced(d,W/2,H/2+88,'27 MARCHESHVAN',ImageFont.truetype(F+'CinzelR.ttf',30),GOLD+(255,),9,True); shadow(im,16,1.1).save(p)
HE='שבת קודש · כ״ז במרחשוון'
def card(p):
    im=Image.new('RGB',(W,H),(0,0,0)); d=ImageDraw.Draw(im); a=ImageFont.truetype(F+'CinzelR.ttf',38); b=ImageFont.truetype(F+'CormI.ttf',36); h=ImageFont.truetype(F+'Frank.ttf',54)
    d.text((W/2,H/2-150),HE,font=h,fill=GOLD,anchor='mm'); spaced(d,W/2,H/2-108,'SHABBAT, 27 MARCHESHVAN',a,GOLD,5,True); d.rectangle([W/2-60,H/2-30,W/2+60,H/2-29],fill=GOLD)
    d.text((W/2,H-70),'Music: “Sheyibaneh Beit HaMikdash”, after the melody of Israel Schorr',font=ImageFont.truetype(F+'CormI.ttf',28),fill=(190,180,165),anchor='mm')
    for i,s in enumerate(['The order of the service follows the Mishnah, the Gemara and the Rambam.','The times are a reconstruction, given in sha’ot zmaniyot:','twelve equal hours of the day, and twelve of the night.']): d.text((W/2,H/2+18+i*48),s,font=b,fill=IV,anchor='mm')
    im.save(p)
NIGHT=lambda k:k[0]=='q' or k in('v02','v03')
FI={'p01':1.2,'q01':.35,'r01':.2,'u02':.15}; FO={'p08':.12,'p09':.5,'q07':.15,'t06':.12,'v03':1.1}
def grade(k):
    cb="rs=-0.05:bs=0.08:gm=-0.01:rh=0.03:bh=-0.03" if NIGHT(k) else "rs=-0.04:bs=0.05:gm=-0.01:rh=0.035:bh=-0.035"
    return f"curves=master='0/0 0.2/0.155 0.5/0.5 0.78/0.83 1/1',colorbalance={cb},eq=saturation=1.12"
def settle(k): # the first frame can still carry the exposure of the scene before it: hold the second instead
    import numpy as np; g=lambda i: np.asarray(Image.open(f'frames/{k}/{i:04d}.jpg').convert('RGB').resize((240,100)),float); a,b,c=g(0),g(1),g(2)
    if np.abs(a-b).mean()>2.5*np.abs(b-c).mean()+1: __import__('shutil').copy(f'frames/{k}/0001.jpg',f'frames/{k}/0000.jpg'); print('settled',k)
def shot(k):
    settle(k)
    st,L,m,name,sp,day=E[k][:6]; use(day); n=round(L*24); src=f'frames/{k}/%04d.jpg'; have=len([x for x in os.listdir(f'frames/{k}') if x.endswith('jpg')]); inp=['-framerate','24','-i',src]
    g=f"[0:v]format=gbrp,{grade(k)},format=gbrp,split[a][b];[b]scale=480:201:flags=area,curves=master='0/0 0.62/0 1/0.85',gblur=sigma=11,scale={W}:{H}:flags=bicubic,format=gbrp[g];[a][g]blend=all_mode=screen:all_opacity=0.55,vignette=PI/6.2,noise=alls=5:allf=t[v]"; last='v'
    if k in('p07','u02'):
        os.makedirs('ttl/'+k,exist_ok=True)
        for i in range(n): title(clock(m+i/24*sp/60),name,f'ttl/{k}/{i:04d}.png')
        inp+=['-framerate','24','-i',f'ttl/{k}/%04d.png']; g+=f";[1:v]format=rgba,fade=in:st=0.15:d=0.4:alpha=1,fade=out:st={L-.5}:d=0.4:alpha=1[t];[v][t]overlay=format=auto[w]"; last='w'
    elif k=='p09' or name:
        p=f'ttl/{k}.png'; main(p) if k=='p09' else title(zman(m),'Erev Shabbat · 26 Marcheshvan' if k=='p01' else name,p)
        a,b=(1.0,L-.55) if k=='p09' else (.25,min(L-.35,3.9)); inp+=['-loop','1','-framerate','24','-t',str(L),'-i',p]
        g+=f";[1:v]format=rgba,fade=in:st={a}:d={.7 if k=='p09' else .35}:alpha=1,fade=out:st={b}:d=0.32:alpha=1[t];[v][t]overlay=format=auto[w]"; last='w'
    f=[]; 
    if k in FI: f.append(f"fade=in:st=0:d={FI[k]}")
    if k in FO: f.append(f"fade=out:st={L-FO[k]}:d={FO[k]}")
    g+=f";[{last}]{','.join(f+['format=yuv420p'])}[o]"
    subprocess.run(['nice','-n','5','ffmpeg','-v','error','-y',*inp,'-filter_complex',g,'-map','[o]','-frames:v',str(min(n,have)),'-r','24','-c:v','libx264','-threads','2','-preset','veryfast','-crf','10',f'fin/{k}.mp4'],check=True); return k,n,have
if __name__=='__main__':
    a=sys.argv[1:]
    if a==['join']:
        END=max(v[0]+v[1] for v in E.values() if len(v)>3); TAIL=7; card('ttl/card.png')
        subprocess.run(['ffmpeg','-v','error','-y','-loop','1','-framerate','24','-t',str(TAIL),'-i','ttl/card.png','-vf',f'fade=in:st=0.2:d=0.7,fade=out:st={TAIL-.8}:d=0.8,format=yuv420p','-r','24','-c:v','libx264','-preset','veryfast','-crf','10','fin/zz.mp4'],check=True)
        open('fin/list','w').write(''.join(f"file '{k}.mp4'\n" for k in ids+['zz']))
        if os.environ.get('LIST'): sys.exit()
        subprocess.run(['ffmpeg','-v','error','-y','-f','concat','-safe','0','-i','fin/list','-i','mix.wav','-filter_complex',f'[1:a]apad,atrim=0:{END+TAIL}[a]','-map','0:v','-map','[a]','-c:v','libx264','-preset','medium','-crf','18','-pix_fmt','yuv420p','-profile:v','high','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-c:a','aac','-b:a','256k','-movflags','+faststart','-metadata','title=Shabbat in the Mikdash','film.mp4'],check=True)
    else:
        for r in ThreadPoolExecutor(2).map(shot,ids if a==['all'] else a): print(*r)
