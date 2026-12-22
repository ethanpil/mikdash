from common import *
import json
FL=json.load(open(O+'plan.json'))['flat']
def hexlin(h):
    h=h.lstrip('#');return tuple((lambda c:c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4)(int(h[i:i+2],16)/255) for i in(0,2,4))
class N:
    def __init__(s,name): s.m,s.nt,s.b=nodes(name)
    def n(s,t,**k):
        x=s.nt.nodes.new('ShaderNode'+t)
        for a,v in k.items():
            if a.startswith('i_'): x.inputs[a[2:].replace('_',' ')].default_value=v
            else: setattr(x,a,v)
        return x
    def l(s,a,b): s.nt.links.new(a,b);return s
    def mix(s,f,a,b,mode='MIX'):
        x=s.n('Mix',data_type='RGBA',blend_type=mode);I=[i for i in x.inputs if i.enabled] if 0 else x.inputs
        for j,v in((0,f),(6,a),(7,b)):
            if hasattr(v,'is_output'): s.l(v,I[j])
            else: I[j].default_value=v if j==0 else (*v[:3],1)
        return x.outputs[2]
    def math(s,op,a,b=0,c=0):
        x=s.n('Math',operation=op)
        for i,v in enumerate((a,b,c)):
            if hasattr(v,'is_output'): s.l(v,x.inputs[i])
            else: x.inputs[i].default_value=v
        return x.outputs[0]
    def noise(s,vec,scale,detail=4,rough=.55): x=s.n('TexNoise');x.inputs['Scale'].default_value=scale;x.inputs['Detail'].default_value=detail;x.inputs['Roughness'].default_value=rough;s.l(vec,x.inputs['Vector']);return x.outputs['Fac']
    def ramp(s,f,*st):
        x=s.n('ValToRGB');e=x.color_ramp.elements
        while len(e)<len(st): e.new(.5)
        for q,(p,c) in zip(e,st): q.position=p;q.color=(*c,1) if len(c)==3 else c
        s.l(f,x.inputs['Fac']);return x.outputs['Color']
    def bump(s,h,st=.4,d=.03): x=s.n('Bump');x.inputs['Strength'].default_value=st;x.inputs['Distance'].default_value=d;s.l(h,x.inputs['Height']);s.l(x.outputs['Normal'],s.b.inputs['Normal'])
    def base(s,c): s.l(c,s.b.inputs['Base Color']);return s
def stone(name,c,bw,bh,mortar=.012,var=.16,uv='uv',tint=False,rough=.85,dirt=.35,world=False,mcol=None):
    t=N(name);geo=t.n('NewGeometry')
    if world: # axis-aligned walls and floors: courses by world position
        P=t.n('SeparateXYZ');t.l(geo.outputs['Position'],P.inputs[0]);Q=t.n('SeparateXYZ');t.l(geo.outputs['Normal'],Q.inputs[0])
        ay=t.math('GREATER_THAN',t.math('ABSOLUTE',Q.outputs[1]),.6);fl=t.math('GREATER_THAN',t.math('ABSOLUTE',Q.outputs[2]),.6)
        u=t.math('ADD',t.math('MULTIPLY',P.outputs[0],ay),t.math('MULTIPLY',P.outputs[1],t.math('SUBTRACT',1,ay)));u=t.math('ADD',t.math('MULTIPLY',P.outputs[0],fl),t.math('MULTIPLY',u,t.math('SUBTRACT',1,fl)));v=t.math('ADD',t.math('MULTIPLY',P.outputs[1],fl),t.math('MULTIPLY',P.outputs[2],t.math('SUBTRACT',1,fl)))
        C=t.n('CombineXYZ');t.l(u,C.inputs[0]);t.l(v,C.inputs[1]);vec=C.outputs[0]
    else: a=t.n('UVMap');a.uv_map=uv;vec=a.outputs[0]
    b=t.n('TexBrick',offset=.42,squash=1,squash_frequency=3);b.inputs['Scale'].default_value=1;b.inputs['Brick Width'].default_value=bw;b.inputs['Row Height'].default_value=bh;b.inputs['Mortar Size'].default_value=mortar;b.inputs['Mortar Smooth'].default_value=.3;b.inputs['Bias'].default_value=0
    b.inputs['Color1'].default_value=(*[min(1,x*(1+var)) for x in c],1);b.inputs['Color2'].default_value=(*[x*(1-var)*f for x,f in zip(c,(1,.97,.9))],1);b.inputs['Mortar'].default_value=(*(mcol or [x*.45 for x in c]),1);t.l(vec,b.inputs['Vector'])
    p=geo.outputs['Position'];n1=t.noise(p,.35,5);n2=t.noise(p,6,6,.65);n3=t.noise(p,.09,3)
    col=t.mix(.55,b.outputs['Color'],t.ramp(n2,(.3,(.72,.68,.6)),(.7,(1.12,1.1,1.06))),'MULTIPLY')
    col=t.mix(dirt,col,t.ramp(n1,(.32,(.5,.42,.32)),(.62,(1,1,1))),'MULTIPLY');col=t.mix(.35,col,t.ramp(n3,(.35,(.85,.8,.72)),(.65,(1.1,1.08,1.04))),'MULTIPLY')
    if tint: q=t.n('Attribute');q.attribute_name='Col';col=t.mix(1,col,q.outputs['Color'],'MULTIPLY')
    t.base(col);t.b.inputs['Roughness'].default_value=rough
    h=t.math('ADD',t.math('MULTIPLY',b.outputs['Fac'],-1),t.math('MULTIPLY',n2,.5));t.bump(h,.55,.035);return t.m
def plain(name,c,rough=.8,metal=0,noise=.25,scale=5,tint=False,bump=.2,em=None):
    t=N(name);g=t.n('NewGeometry');n=t.noise(g.outputs['Position'],scale,5);col=t.mix(noise,c,t.ramp(n,(.3,tuple(x*.55 for x in c)),(.7,tuple(min(1,x*1.3) for x in c))))
    if tint: q=t.n('Attribute');q.attribute_name='Col';col=t.mix(1,col,q.outputs['Color'],'MULTIPLY')
    t.base(col);t.b.inputs['Roughness'].default_value=rough;t.b.inputs['Metallic'].default_value=metal
    if bump: t.bump(n,bump,.03)
    if em: t.b.inputs['Emission Color'].default_value=(*em[:3],1);t.b.inputs['Emission Strength'].default_value=em[3]
    return t.m
def cloth():
    t=N('cloth');q=t.n('Attribute');q.attribute_name='Col';u=t.n('UVMap');u.uv_map='uv';w=t.n('TexWave',wave_type='BANDS',bands_direction='Y');w.inputs['Scale'].default_value=1.7;w.inputs['Distortion'].default_value=0;t.l(u.outputs[0],w.inputs['Vector'])
    r=t.n('ObjectInfo');c=t.mix(t.math('MULTIPLY',t.math('GREATER_THAN',w.outputs['Fac'],.86),.55),q.outputs['Color'],(.9,.84,.7));t.base(c);t.b.inputs['Roughness'].default_value=.9
    tr=t.n('BsdfTranslucent');t.l(c,tr.inputs['Color']);m=t.n('MixShader');m.inputs[0].default_value=.3;out=t.nt.nodes['Material Output'];t.l(t.b.outputs[0],m.inputs[1]);t.l(tr.outputs[0],m.inputs[2]);t.l(m.outputs[0],out.inputs['Surface']);return t.m
def wood(name='wood'):
    t=N(name);g=t.n('NewGeometry');mp=t.n('Mapping');mp.inputs['Scale'].default_value=(14,14,1.2);t.l(g.outputs['Position'],mp.inputs['Vector']);n=t.noise(mp.outputs[0],1,5);q=t.n('Attribute');q.attribute_name='Col'
    t.base(t.mix(1,t.ramp(n,(.3,(.11,.055,.025)),(.7,(.36,.21,.11))),q.outputs['Color'],'MULTIPLY'));t.b.inputs['Roughness'].default_value=.7;t.bump(n,.3,.01);return t.m
def foliage(name,c1,c2,flower=None,ff=.0,trans=.35):
    """leaf quads: colour by instance and by place"""
    t=N(name);g=t.n('NewGeometry');o=t.n('ObjectInfo');i=t.n('Attribute',attribute_type='INSTANCER');i.attribute_name='rnd';n=t.noise(g.outputs['Position'],1.3,3)
    f=t.math('ADD',t.math('MULTIPLY',n,.7),t.math('MULTIPLY',t.math('SUBTRACT',i.outputs['Fac'],.5),.7));c=t.ramp(f,(.12,c1),(.75,c2))
    r=g.outputs['Random Per Island'];c=t.mix(.35,c,t.ramp(r,(0,(.6,.65,.5)),(1,(1.35,1.3,1.1))),'MULTIPLY')
    if flower: c=t.mix(t.math('GREATER_THAN',r,1-ff),c,flower)
    t.base(c);t.b.inputs['Roughness'].default_value=.6;tr=t.n('BsdfTranslucent');t.l(c,tr.inputs['Color']);m=t.n('MixShader');m.inputs[0].default_value=trans;out=t.nt.nodes['Material Output'];t.l(t.b.outputs[0],m.inputs[1]);t.l(tr.outputs[0],m.inputs[2]);t.l(m.outputs[0],out.inputs['Surface']);return t.m
def ground():
    """hills: fields of many greens, terrace walls along the contours, flowers, rock where it is steep; earth in the city"""
    t=N('ground');g=t.n('NewGeometry');p=g.outputs['Position'];S=t.n('SeparateXYZ');t.l(p,S.inputs[0]);Nn=t.n('SeparateXYZ');t.l(g.outputs['Normal'],Nn.inputs[0]);q=t.n('Attribute');q.attribute_name='Col';ch=t.n('SeparateColor');t.l(q.outputs['Color'],ch.inputs[0]);city=ch.outputs[0];ter=ch.outputs[1]
    big=t.n('Mapping');big.inputs['Scale'].default_value=(1/85,1/55,0);d=t.n('TexNoise');d.inputs['Scale'].default_value=.01;t.l(p,d.inputs['Vector']);w=t.n('VectorMath',operation='MULTIPLY_ADD');t.l(d.outputs['Color'],w.inputs[0]);w.inputs[1].default_value=(90,90,0);t.l(p,w.inputs[2]);t.l(w.outputs[0],big.inputs['Vector'])
    v=t.n('TexVoronoi',feature='F1');v.inputs['Scale'].default_value=1;t.l(big.outputs[0],v.inputs['Vector']);k=t.n('SeparateColor');t.l(v.outputs['Color'],k.inputs[0])
    field=t.ramp(k.outputs[0],(0,(.13,.21,.045)),(.18,(.20,.27,.06)),(.34,(.10,.18,.038)),(.5,(.30,.32,.085)),(.62,(.15,.24,.05)),(.74,(.36,.32,.12)),(.86,(.26,.165,.09)),(1,(.14,.24,.045)))
    field.node.color_ramp.interpolation='CONSTANT'
    n1=t.noise(p,.03,6,.6);n2=t.noise(p,.5,6,.7);n3=t.noise(p,3,4,.7)
    c=t.mix(.6,field,t.ramp(n1,(.3,(.6,.72,.5)),(.7,(1.35,1.25,1.0))),'MULTIPLY');c=t.mix(.7,c,t.ramp(n2,(.3,(.6,.6,.5)),(.7,(1.3,1.3,1.15))),'MULTIPLY')
    # crop rows
    row=t.n('TexWave');row.inputs['Scale'].default_value=.45;row.inputs['Distortion'].default_value=1.2;row.inputs['Detail Scale'].default_value=.1;t.l(p,row.inputs['Vector']);c=t.mix(t.math('MULTIPLY',t.math('GREATER_THAN',k.outputs[1],.55),t.math('MULTIPLY',row.outputs['Fac'],.35)),c,(.13,.085,.045))
    # flowers in drifts: anemones, mustard, chamomile
    fl=t.math('MULTIPLY',t.math('GREATER_THAN',t.noise(p,1.9,3,.8),.63),t.math('GREATER_THAN',t.noise(p,.045,3),.52));c=t.mix(t.math('MULTIPLY',fl,.75),c,t.ramp(k.outputs[2],(0,(.75,.05,.03)),(.35,(.85,.62,.05)),(.7,(.85,.83,.75)),(1,(.55,.2,.5))));c.node.inputs[7].links[0].from_node.color_ramp.interpolation='CONSTANT'
    # terrace walls: a stone band each 2.6 m of height
    z=t.math('ADD',S.outputs[2],t.math('MULTIPLY',n1,2.2));fr=t.math('FRACT',t.math('DIVIDE',z,2.6));wl=t.math('LESS_THAN',fr,t.math('MULTIPLY',n2,.30));slope=t.math('SUBTRACT',1,Nn.outputs[2]);ws=t.math('MULTIPLY',t.math('MULTIPLY',wl,ter),t.math('GREATER_THAN',t.noise(p,.018,3),.47))
    st=t.ramp(n3,(.3,(.25,.2,.14)),(.7,(.46,.40,.31)));c=t.mix(t.math('MULTIPLY',ws,.6),c,st)
    rock=t.math('MULTIPLY',t.math('GREATER_THAN',t.math('ADD',n2,t.math('MULTIPLY',slope,1.2)),.74),.8);c=t.mix(rock,c,st)
    earth=t.ramp(n2,(.3,(.30,.22,.14)),(.7,(.52,.42,.30)));c=t.mix(city,c,earth);t.base(c);t.b.inputs['Roughness'].default_value=.95;t.bump(t.math('ADD',n2,t.math('MULTIPLY',ws,1.2)),.6,.25);return t.m
WORLD={}
def world_mats(keys):
    out={}
    for k in keys:
        b=k[2:] if k.startswith('t_') else k;f=FL.get(b.split('~')[0]) or '#c8b89a';c=hexlin(f) if isinstance(f,str) else tuple(f[:3])
        if b.startswith('gold') : m=plain(k,(1,.70,.26),.24,1,.12,2,bump=.12)
        elif b=='bronze_corinthian': m=plain(k,(.95,.62,.28),.3,1,.15)
        elif b=='silver': m=plain(k,(.9,.89,.86),.28,1,.1)
        elif b.startswith('copper'): m=plain(k,(.8,.4,.22),.35,1,.2)
        elif b in('iron','lead'): m=plain(k,(.18,.17,.16),.5,.8)
        elif b.startswith('herodian_wall_inner'): m=stone(k,(.80,.74,.62),2.1,.96,.02,.10,world=True)
        elif b.startswith('herodian'): m=stone(k,(.78,.70,.56),2.3,1.05,.025,.12,world=True)
        elif b=='heichal_whitewash': m=stone(k,(.90,.88,.83),1.9,.96,.014,.05,world=True,dirt=.08,mcol=(.62,.62,.62))
        elif b=='ashlar_plain': m=stone(k,(.76,.68,.55),1.1,.55,.014,.13,world=True)
        elif b.startswith('paving'): m=stone(k,(.80,.74,.63) if 'azarah' in b else (.74,.66,.53),1.25,.95,.012,.13,world=True,dirt=.3,mcol=(.35,.29,.21))
        elif b=='steps_stone': m=stone(k,(.82,.76,.66),1.6,3,.012,.08,world=True)
        elif 'marble' in b: m=plain(k,(.90,.88,.84) if 'kochla' not in b else (.35,.5,.6),.35,0,.12,1.5,bump=.02)
        elif 'whitewash' in b or 'plaster' in b: m=plain(k,(.90,.88,.82) if 'soot' not in b else (.35,.32,.3),.9,0,.15,1.5)
        elif 'cedar' in b or 'timber' in b or 'lattice' in b or 'oak' in b:
            m=wood(k)
            for x in list(m.node_tree.links):
                if x.from_node.type=='ATTRIBUTE': m.node_tree.links.remove(x)
            for x in m.node_tree.nodes:
                if x.type=='MIX': x.inputs[7].default_value=(1.25,.95,.75,1)
            if 'lattice' in b:
                t=N.__new__(N);t.m=m;t.nt=m.node_tree;t.b=t.nt.nodes['Principled BSDF'];g=t.n('NewGeometry');S_=t.n('SeparateXYZ');t.l(g.outputs['Position'],S_.inputs[0]);h=t.math('ADD',S_.outputs[0],S_.outputs[1])
                q=[t.math('LESS_THAN',t.math('FRACT',t.math('MULTIPLY',t.math(o,h,S_.outputs[2]),6.5)),.34) for o in('ADD','SUBTRACT')];t.l(t.math('MAXIMUM',*q),t.b.inputs['Alpha'])
        elif 0: pass
        elif b in('parochet',): m=plain(k,(.22,.05,.16),.9,0,.5,9)
        elif 'linen' in b: m=plain(k,(.9,.88,.82),.9)
        elif b=='sikra_red': m=plain(k,(.55,.03,.02),.8)
        elif b=='water': m=plain(k,(.05,.12,.13),.05,0,.1,bump=.05)
        elif b=='terracotta': m=plain(k,(.52,.25,.13),.8)
        elif 'ash' in b: m=plain(k,(.42,.40,.38),.95,em=None)
        elif 'roof' in b: m=plain(k,(.62,.53,.40),.95)
        else: m=plain(k,c,.85)
        out[k]=m
    return out
