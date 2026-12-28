# strip.py OUT ids : five frames of each shot, straight from the render, with a quick grade
import sys,numpy as np; from PIL import Image,ImageDraw
o,ids=sys.argv[1],sys.argv[2:]; w,h=480,201; im=Image.new('RGB',(w*5,h*len(ids))); d=ImageDraw.Draw(im); xs=[0,51,128,199,255]; ys=[0,40,128,212,255]; lut=[int(np.interp(i,xs,ys)) for i in range(256)]*3
for r,k in enumerate(ids):
    n=int(open(f'frames/{k}/done').read())
    for c in range(5): im.paste(Image.open(f'frames/{k}/{round(c*(n-1)/4):04d}.jpg').convert('RGB').resize((w,h)).point(lut),(c*w,r*h))
    d.text((6,r*h+4),k,fill=(255,255,0))
im.save(f'out/{o}.jpg',quality=88)
