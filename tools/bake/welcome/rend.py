import sys,os,time;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from common import *
W=dict(a.split('=') for a in sys.argv[1:] if '=' in a);w,h,spp=int(W.get('w',800)),int(W.get('h',450)),int(W.get('spp',16));t0=time.time()
bpy.ops.wm.open_mainfile(filepath=D+'/'+W.get('scene','scene')+'.blend');cam=[float(v) for v in W.get('cam','196.8,220.8,44.16,241,-13,42').split(',')]
for o in [o for o in bpy.data.objects if o.type=='CAMERA']: bpy.data.objects.remove(o)
import smoke;smoke.make()
sc=cycles(w,h,spp);sc.cycles.volume_max_steps=256
# the sun in two parts, one of which the smoke does not hinder: its shadow on the front stays light
su=bpy.data.objects['sun'];s2=su.copy();s2.data=su.data.copy();s2.name='sun_b';link(s2);s2.data.energy=su.data.energy*.62;su.data.energy*=.38
bc=bpy.data.collections.new('nosmoke');s2.light_linking.blocker_collection=bc;bc.objects.link(bpy.data.objects['smoke']);bc.collection_objects[0].light_linking.link_state='EXCLUDE'

if W.get('thr'): sc.cycles.adaptive_threshold=float(W['thr'])
camera(cam[:3],cam[3],cam[4],cam[5],w,h)
if W.get('shift'): bpy.data.cameras['cam'].shift_x,bpy.data.cameras['cam'].shift_y=[float(v) for v in W['shift'].split(',')]
if W.get('border'): b=[float(v) for v in W['border'].split(',')];r=sc.render;r.use_border=True;r.use_crop_to_border=True;r.border_min_x,r.border_max_x,r.border_min_y,r.border_max_y=b
if W.get('hide'):
    for n in W['hide'].split(','):
        if n in bpy.data.objects: bpy.data.objects[n].hide_render=True
sc.view_layers[0].use_pass_z=True;im=sc.render.image_settings
if W.get('depth'):
    sc.cycles.use_denoising=False;sc.cycles.samples=spp;sc.cycles.use_adaptive_sampling=False;sc.cycles.max_bounces=0
    for n in('smoke','fire','sun','sun_b','fl'):
        if n in bpy.data.objects: bpy.data.objects[n].hide_render=True
im.media_type='MULTI_LAYER_IMAGE';im.file_format='OPEN_EXR_MULTILAYER';im.color_depth='16';im.exr_codec='ZIP'
Bs=W['borders'].split(';') if W.get('borders') else [W.get('border')]
sc.render.use_persistent_data=len(Bs)>1
for n,b in enumerate(Bs):
    r=sc.render;r.use_border=r.use_crop_to_border=bool(b)
    if b: r.border_min_x,r.border_max_x,r.border_min_y,r.border_max_y=[float(v) for v in b.split(',')]
    r.filepath=D+'/'+W.get('out','p')+('_%d'%n if len(Bs)>1 else '')+'.exr';print('open',time.time()-t0,flush=True);bpy.ops.render.render(write_still=True);print('part',n,time.time()-t0,flush=True)
print('done',time.time()-t0,flush=True)
