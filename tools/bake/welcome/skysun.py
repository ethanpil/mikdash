from common import *
import numpy as np
def sky(az,env,name='kloofendal_48d_partly_cloudy_puresky',el=27):
    """the sky's light without its sun (cut off), and a sun of our own where the hour puts it"""
    p=f'{D}/ph/{name}/{name}.exr';q=f'{D}/ph/{name}_nosun.exr'
    im=bpy.data.images.load(p);w,h=im.size;px=np.empty(w*h*4,np.float32);im.pixels.foreach_get(px);px=px.reshape(h,w,4);j,i=np.unravel_index(px[:,:,:3].sum(2).argmax(),(h,w));px[:,:,:3]=np.minimum(px[:,:,:3],6)
    o=bpy.data.images.new('ns',w,h,float_buffer=True);o.pixels.foreach_set(px.ravel());o.filepath_raw=q;o.file_format='OPEN_EXR';o.save();ang=math.pi-2*math.pi*(i+.5)/w;want=math.radians(90-az)
    print('SKY sun az in map',math.degrees(ang),'mean',px[h//2:,:,:3].mean((0,1)),flush=True);sun_sky(az,el,float(__import__('os').environ.get('SUN','7')),q,ang-want,env);
    nt=bpy.context.scene.world.node_tree;bg=nt.nodes['Background'];lp=nt.nodes.new('ShaderNodeLightPath');m=nt.nodes.new('ShaderNodeMath');m.operation='MULTIPLY_ADD';m.inputs[1].default_value=env*.7;m.inputs[2].default_value=env;nt.links.new(lp.outputs['Is Camera Ray'],m.inputs[0]);nt.links.new(m.outputs[0],bg.inputs['Strength']);return az,el
