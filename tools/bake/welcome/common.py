# shared helpers of the welcome picture's Blender scripts; WELCOME = the work folder
import bpy,numpy as np,json,os,math,random
from mathutils import Matrix,Vector
D=os.path.abspath(os.environ.get('WELCOME','tmp/welcome'));O=D+'/out/';A=.48
def link(o,col=None):
    (col or bpy.context.scene.collection).objects.link(o);return o
def mesh(name,co,tri,uv=None,col=None,mats=(),matidx=None,smooth=False):
    me=bpy.data.meshes.new(name);co=np.asarray(co,np.float32);tri=np.asarray(tri,np.int32)
    k=tri.shape[1];n=len(tri)
    me.vertices.add(len(co));me.vertices.foreach_set('co',co.ravel())
    me.loops.add(n*k);me.loops.foreach_set('vertex_index',tri.ravel())
    me.polygons.add(n);me.polygons.foreach_set('loop_start',np.arange(0,n*k,k,dtype=np.int32))
    if uv is not None: me.uv_layers.new(name='uv').data.foreach_set('uv',np.asarray(uv,np.float32).ravel())
    if col is not None:
        a=me.attributes.new('Col','FLOAT_COLOR','POINT');a.data.foreach_set('color',np.asarray(col,np.float32).ravel())
    for m in mats: me.materials.append(m)
    if matidx is not None: me.polygons.foreach_set('material_index',np.asarray(matidx,np.int32))
    if smooth: me.polygons.foreach_set('use_smooth',np.ones(n,bool))
    me.update();me.validate() if False else None
    return me
def nodes(name):
    m=bpy.data.materials.new(name);m.use_nodes=True;nt=m.node_tree;return m,nt,nt.nodes['Principled BSDF']
def people_mat():
    m,nt,b=nodes('people');a=nt.nodes.new('ShaderNodeAttribute');a.attribute_name='Col'
    # dyes a little fuller, and no two garments quite alike
    q=nt.nodes.new('ShaderNodeAttribute');q.attribute_type='INSTANCER';q.attribute_name='rnd';h=nt.nodes.new('ShaderNodeHueSaturation');f=nt.nodes.new('ShaderNodeMapRange');f.inputs['To Min'].default_value=.475;f.inputs['To Max'].default_value=.515;nt.links.new(q.outputs['Fac'],f.inputs['Value']);nt.links.new(f.outputs['Result'],h.inputs['Hue']);h.inputs['Saturation'].default_value=1.08
    w=nt.nodes.new('ShaderNodeTexWhiteNoise');w.noise_dimensions='1D';nt.links.new(q.outputs['Fac'],w.inputs['W']);v=nt.nodes.new('ShaderNodeMapRange');v.inputs['To Min'].default_value=.7;v.inputs['To Max'].default_value=1.12;nt.links.new(w.outputs['Value'],v.inputs['Value']);nt.links.new(v.outputs['Result'],h.inputs['Value']);nt.links.new(a.outputs['Color'],h.inputs['Color'])
    nt.links.new(h.outputs['Color'],b.inputs['Base Color']);nt.links.new(a.outputs['Alpha'],b.inputs['Metallic']);b.inputs['Roughness'].default_value=.75
    r=nt.nodes.new('ShaderNodeMapRange');r.inputs['To Min'].default_value=.8;r.inputs['To Max'].default_value=.3;nt.links.new(a.outputs['Alpha'],r.inputs['Value']);nt.links.new(r.outputs['Result'],b.inputs['Roughness'])
    return m
def load_cap(name):
    P=np.fromfile(O+name+'.pos',np.float32).reshape(-1,3);C=np.fromfile(O+name+'.col',np.uint8).reshape(-1,4);I=np.fromfile(O+name+'.idx',np.uint32);J=json.load(open(O+name+'.json'))
    c=np.empty((len(C),4),np.float32);c[:,:3]=(C[:,:3]/255.)**2;c[:,3]=C[:,3]/254.;return P,c,I,J
def figure_lib(mat,scale=1.0):
    """tag -> list of (mesh); origin at the feet, facing +Y (north)"""
    P,C,I,J=load_cap('lib');L=J['tag'];cells={}
    for k,h in enumerate(J['head']):
        x,y=h[5]/A,h[6]/A;gx=round((x-200)/14);gy=round((y-200)/14+ (0.12 if (y-200)/14%1>.6 else 0));i=gy*14+gx
        if not(0<=gx<14 and 0<=i<len(L)): continue
        cells.setdefault(i,[]).append(h)
    out={}
    for i,hs in cells.items():
        e=L[i];co=[];tr=[];cc=[];n=0
        for h in hs:
            _,v0,nv,i0,ni=h[:5];co.append(P[v0:v0+nv]);cc.append(C[v0:v0+nv]);tr.append(I[i0:i0+ni].astype(np.int64)-0+n);n+=nv
        co=np.concatenate(co)-np.array([e['X']*A,e['Y']*A,500*A],np.float32);tr=np.concatenate(tr).reshape(-1,3);cc=np.concatenate(cc)
        used,inv=np.unique(tr,return_inverse=True)
        me=mesh('fig_%s_%d'%(e['tag'],i),co[used],inv.reshape(-1,3),col=cc[used],mats=[mat],smooth=True);me['role']=e['role'];out.setdefault(e['tag'],[]).append(me)
    return out
def cycles(w,h,spp,denoise=True):
    s=bpy.context.scene;s.render.engine='CYCLES';c=s.cycles;c.device='CPU';c.samples=spp;c.use_adaptive_sampling=True;c.adaptive_threshold=.02;c.use_denoising=denoise
    if denoise: c.denoiser='OPENIMAGEDENOISE'
    c.max_bounces=14;c.diffuse_bounces=3;c.glossy_bounces=3;c.transparent_max_bounces=12;c.volume_bounces=14;c.caustics_reflective=False;c.caustics_refractive=False;c.sample_clamp_indirect=4
    s.render.resolution_x=w;s.render.resolution_y=h;s.render.resolution_percentage=100;s.render.threads_mode='AUTO';s.render.use_persistent_data=False
    s.view_settings.view_transform='AgX';s.view_settings.look='AgX - Medium High Contrast' if False else 'None';return s
def sun_sky(az,alt,strength=4.5,hdri=None,rot=0,env=1.0):
    s=bpy.context.scene;l=bpy.data.lights.new('sun','SUN');l.energy=strength;l.angle=.0093;l.color=(1,.88,.72);o=link(bpy.data.objects.new('sun',l))
    a=math.radians(az);e=math.radians(alt);d=Vector((math.sin(a)*math.cos(e),math.cos(a)*math.cos(e),math.sin(e)));o.rotation_euler=d.to_track_quat('Z','Y').to_euler()
    w=bpy.data.worlds.new('w');s.world=w;w.use_nodes=True;nt=w.node_tree;bg=nt.nodes['Background'];bg.inputs['Strength'].default_value=env
    if hdri:
        t=nt.nodes.new('ShaderNodeTexEnvironment');t.image=bpy.data.images.load(hdri);m=nt.nodes.new('ShaderNodeMapping');c=nt.nodes.new('ShaderNodeTexCoord');m.inputs['Rotation'].default_value[2]=rot
        nt.links.new(c.outputs['Generated'],m.inputs['Vector']);nt.links.new(m.outputs['Vector'],t.inputs['Vector']);nt.links.new(t.outputs['Color'],bg.inputs['Color'])
    else: bg.inputs['Color'].default_value=(.35,.55,.95,1)
    return o
def camera(p,heading,pitch,fov_v,w,h):
    c=bpy.data.cameras.new('cam');o=link(bpy.data.objects.new('cam',c));o.location=p;o.rotation_euler=(math.radians(90+pitch),0,-math.radians(heading));c.sensor_fit='VERTICAL';c.angle=math.radians(fov_v);c.clip_end=30000;c.clip_start=.5;bpy.context.scene.camera=o;return o
def render(path):
    s=bpy.context.scene;s.render.filepath=path;s.render.image_settings.file_format='PNG';bpy.ops.render.render(write_still=True)
