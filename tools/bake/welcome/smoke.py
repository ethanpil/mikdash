# the column of smoke over the altar: straight as a staff (Avot 5:5; Yoma 21b), billowing within itself
from common import *
def make(AL=(105.597,153.418),z0=13.6,h=150,D=5,r0=1.25,r1=4.8,cut=.50,edge=.20,gain=12.0):
    for n in('smoke',):
        if n in bpy.data.objects: bpy.data.objects.remove(bpy.data.objects[n])
    n=24;v=[];f=[]
    for i in range(25):
        t=i/24;r=1.35*(r0+r1*t)
        for k in range(n): a=2*math.pi*k/n;v.append((AL[0]+r*math.cos(a),AL[1]+r*math.sin(a),z0+t*h))
    for i in range(24):
        for k in range(n): a=i*n+k;b=i*n+(k+1)%n;f+=[(a,b,b+n),(a,b+n,a+n)]
    c0=len(v);v+=[(AL[0],AL[1],z0),(AL[0],AL[1],z0+h)]
    for k in range(n): f+=[(c0,(k+1)%n,k),(c0+1,24*n+k,24*n+(k+1)%n)]
    m=bpy.data.materials.new('smoke2');m.use_nodes=True;nt=m.node_tree;nt.nodes.remove(nt.nodes['Principled BSDF']);N=nt.nodes.new;L=nt.links.new
    vol=N('ShaderNodeVolumePrincipled');vol.inputs['Color'].default_value=(.985,.985,.985,1);vol.inputs['Anisotropy'].default_value=.25;L(vol.outputs[0],nt.nodes['Material Output'].inputs['Volume'])
    def M(op,a,b=0,c=None):
        x=N('ShaderNodeMath');x.operation=op
        for i,q in enumerate((a,b) if c is None else (a,b,c)):
            if hasattr(q,'is_output'): L(q,x.inputs[i])
            else: x.inputs[i].default_value=q
        return x.outputs[0]
    g=N('ShaderNodeNewGeometry');s=N('ShaderNodeSeparateXYZ');L(g.outputs['Position'],s.inputs[0]);x=M('SUBTRACT',s.outputs[0],AL[0]);y=M('SUBTRACT',s.outputs[1],AL[1]);t=M('MAXIMUM',M('DIVIDE',M('SUBTRACT',s.outputs[2],z0),h),0)
    R=M('ADD',r0,M('MULTIPLY',t,r1));rn=M('DIVIDE',M('SQRT',M('ADD',M('MULTIPLY',x,x),M('MULTIPLY',y,y))),R)
    # the eddies grow with the column: noise in units of its radius, laid along the integral of dz / r
    e=N('ShaderNodeCombineXYZ');L(M('DIVIDE',x,R),e.inputs[0]);L(M('DIVIDE',y,R),e.inputs[1]);L(M('MULTIPLY',M('LOGARITHM',M('ADD',1,M('MULTIPLY',t,r1/r0)),math.e),h/r1*.72),e.inputs[2])
    no=N('ShaderNodeTexNoise');no.inputs['Scale'].default_value=.95;no.inputs['Detail'].default_value=5;no.inputs['Roughness'].default_value=.55;no.inputs['Distortion'].default_value=.5;L(e.outputs[0],no.inputs['Vector'])
    d=M('MINIMUM',M('MAXIMUM',M('MULTIPLY',M('SUBTRACT',no.outputs['Fac'],M('ADD',cut-.22,M('MULTIPLY',M('POWER',rn,2.0),edge))),gain),0),1)
    fade=M('MULTIPLY',M('SUBTRACT',1.03,M('POWER',t,1.6)),M('MINIMUM',M('ADD',.35,M('MULTIPLY',t,22)),1));L(M('MULTIPLY',M('MULTIPLY',d,fade),M('DIVIDE',D,M('ADD',.6,M('MULTIPLY',R,.55)))),vol.inputs['Density'])
    me=mesh('smoke',np.array(v,float),np.array(f),mats=[m]);o=link(bpy.data.objects.new('smoke',me));return o
