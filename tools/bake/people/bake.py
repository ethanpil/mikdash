"""Bakes the people's parts and atlases (docs/decisions/people-prepared-assets.md):
  python bake.py <mh dir> <rigs.json> <work dir with the drapes> <stage dir> [step …]
(steps: head_man, limbs, ketonet, hats, …; without any, all. The atlases are kept between runs in <stage>/*.npy.)
Writes <stage>/<part>.json/.raw for pack.mjs and <stage>/{skinCol,skinNrm,cloth}.png (2048²)."""
import json
import os
import pickle
import sys
import numpy as np
import bpy  # noqa: F401  (mathutils needs it loaded first)
import mh
import fit
import head
import hair
import headgear
import limbs
import parts
import beasts
import hide
import birds
from bakelib import image_write
from faces import MIX, DELTA, HO
from shells import beard_thick, scalp_thick

D, rigs, work, out, *steps = sys.argv[1:]
do = lambda n: not steps or n in steps
os.makedirs(out, exist_ok=True)
N = 2048
RIGS = json.load(open(rigs))
rig = RIGS['man']
bones = {n: i for i, n in enumerate(rig['names'])}
bones['n'] = len(rig['names'])
base = mh.Base(f'{D}/base.obj', f'{D}/mh/makehuman/data', f'{D}/default_weights.mhw')


def atlas(name, blank):
    p = f'{out}/{name}.npy'
    return np.load(p) if steps and os.path.exists(p) else blank


skc = atlas('skinCol', np.concatenate([np.full((N, N, 3), 0.73, np.float32), np.zeros((N, N, 1), np.float32)], -1))
skn = atlas('skinNrm', np.concatenate([np.full((N, N, 2), 0.5, np.float32), np.full((N, N, 1), 0.55, np.float32)], -1))
cloth = atlas('cloth', np.concatenate([np.full((N, N, 2), 0.5, np.float32), np.ones((N, N, 2), np.float32)], -1))
if cloth.shape[2] == 3:
    cloth = np.concatenate([cloth, np.ones((N, N, 1), np.float32)], -1)
HAIR = (0.5, 0.5, 0.25, 0.25)

if do('hair'):
    hc, hn = hair.strands(496, 496)
    parts.tile(skc, HAIR, np.pad(hc, ((8, 8), (8, 8), (0, 0)), mode='wrap'))
    parts.tile(skn, HAIR, np.pad(hn, ((8, 8), (8, 8), (0, 0)), mode='wrap'))

if do('tiles'):
    for rect, (c_, n_) in ((parts.FLEECE, beasts.fleece_tile()), (parts.COAT, beasts.coat_tile())):
        parts.tile_wrap(skc, rect, c_)
        parts.tile_wrap(skn, rect, n_)

def headj(r):
    """the head joint (y, z) and the head's size of a rig: the woman's kerchief and the veil, made on the man's, are compared through them"""
    R = RIGS[r]
    q = R['rest'][R['names'].index('head')]
    return [round(q[1], 5), round(q[2], 5), R['dims'].get('headS', R['dims']['H'])]


if do('lamb'):
    B = beasts.sheep(RIGS['lamb'], 'lamb')
    beasts.udder(B)
    beasts.save(B, 'lamb', out, parts.put)
for k, make in (('goat', hide.goat), ('bull', hide.bull)):
    if do(k):
        B = make(RIGS[k], k)
        if k == 'goat':
            beasts.udder(B, 1.3)
        beasts.save(B, k, out, parts.put)
for k in ('pigeon', 'turtledove'):
    if do(k):
        c_, n_ = birds.plumage(k)
        parts.tile(skc, birds.TILE[k], c_)
        parts.tile(skn, birds.TILE[k], n_)
        B = beasts.Beast({**RIGS['dove'], 'dims': {**RIGS['dove']['dims'], 'head': .03}}, 'dove', 'dove')
        birds.bird(B, k)
        beasts.save(B, k, out, parts.put)
if do('horns'):      # the ram is the lamb's shape on the ram's rig with its own horns; the she-goat's horns are shorter
    for name, (rg, kind, horn) in dict(ram=('ram', 'sheep', 'ram'), shegoat=('goat', 'goat', 'goat_f')).items():
        B = beasts.Beast(RIGS[rg], kind, rg)
        beasts.horns(B, horn)
        beasts.save(B, name, out, parts.put)

F = fit.fit(base, base.shape(MIX['mature']), rig)
f = base.f[base.faces('body')]
body = (F['p'], np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]]))
# the faces: tag (the app's FACE_OF) → mixture, rig, place in the atlas, beards and hair lengths
FACES = dict(
    man=('mature', 'man', 0, dict(short=.034, long=.075), dict(short=.007, bald=0)),
    elder=('elder', 'elder', .25, dict(long=.085), dict(short=.006)),
    woman=('woman', 'woman', .5, {}, dict(short=.009)),
    boy=('youth', 'boy', .75, {}, dict(short=.009)),
)
COLLAR = None
for tag, (mix, rg, x0, beards, scalps) in FACES.items():
    if not do('head_' + tag):
        continue
    if COLLAR is None:
        # one neck for every garment: what all of them hide is left out, and it draws in under the closest, the ketonet
        cs = []
        for k in ('ketonet', 'tunic_long', 'tunic_short'):
            x, G = pickle.load(open(f'{work}/{k}.pkl', 'rb'))[:2]
            cs.append(head.collar(base, F, (x, G.tri)))
        COLLAR = (cs[0][0] & cs[1][0] & cs[2][0], cs[0][1])
    R = RIGS[rg]
    parts.head_parts(tag, out, head.Head(base, R, MIX[mix], DELTA[mix], bones, HO[mix], collar=COLLAR), bones, (x0, 0, .25, .5), HAIR, skc, skn, rig=rg,
                     beard={k: dict(len=v, thick=beard_thick(v), wave=.005, drop=(0, -.8 if v < .05 else -1.1, -.1)) for k, v in beards.items()},
                     scalp={k: dict(thick=scalp_thick(v), drop=(0, -.4, 0), wave=.003 if v else 0, bald=not v) for k, v in scalps.items()})
if do('limbs'):
    made = {}
    for k, r in dict(hand=(0, .5, .25, .25), foot=(.25, .5, .25, .25)).items():
        made[k] = parts.limb_part(k, out, limbs.Limb(base, F, bones, k), r, skc, skn, {})
    parts.bare_part('shin', out, limbs.Limb(base, F, bones, 'shin'), made['foot'], 'foot_l', 'shin_l')
    parts.bare_part('farm', out, limbs.Limb(base, F, bones, 'farm'), made['hand'], 'hand_l', 'farm_l')

if do('torso'):
    parts.torso_part('torso', out, base, F, bones)

J = F['J']
if do('ketonet'):
    x, G = pickle.load(open(f'{work}/ketonet.pkl', 'rb'))[:2]
    sim = parts.tunic_parts('ketonet', out, x, G, F, rig, bones, cloth, (.004, .004), dict(cls=parts.CLS['GA'], pat=parts.PAT['CLOTH_BOX'], rough=.86, grp=0), under=[body])
    parts.band('avnet', out, sim, F, rig, bones, J['chest'][1] - .035, .03, dict(cls=0, pat=parts.PAT['AVNET'], rough=.8, grp=0, flat=1))
if do('kerchief'):
    parts.kerchief_part('kerchief', out, base, fit.fit(base, base.shape(MIX['woman']), RIGS['woman']), bones, dict(cls=0, pat=8, rough=.9, grp=0, rig='woman', head=1, over=['head_woman'], gap=.0015, joint=headj('woman')))
if do('meil'):
    k, K = pickle.load(open(f'{work}/ketonet.pkl', 'rb'))[:2]
    parts.meil_part('meil', out, *pickle.load(open(f'{work}/meil.pkl', 'rb'))[:2], F, rig, bones, [body, (k, K.tri)], dict(cls=0, pat=6, rough=.88, grp=0, over=['ketonet'], gap=.0015, **{'from': .15}))
for k, at, dye in (('tunic_long', (.004, .44), None), ('tunic_short', (.562, .44), .085)):
    if do(k):
        x, G = pickle.load(open(f'{work}/{k}.pkl', 'rb'))[:2]
        sim = parts.tunic_parts(k, out, x, G, F, rig, bones, cloth, at, dict(cls=parts.CLS['GA'], pat=parts.PAT['CLAVI' if dye else 'CLOTH_WOOL'], rough=.9, grp=0), under=[body], clavi=dye, M=parts.WOOL_M)
        parts.band(k.replace('tunic', 'belt'), out, sim, F, rig, bones, J['spine'][1] - .01, .02, dict(cls=parts.CLS['STRIPE'], pat=parts.PAT['WOOL'], rough=.9, grp=0, flat=1), thick=.005, wind=2, ends=True)
for k, grp in dict(mantle=1, veil=0, headcloth=2).items():
    if do(k):
        x, G = pickle.load(open(f'{work}/tunic_long.pkl', 'rb'))[:2]
        parts.sheet_part(k, out, pickle.load(open(f'{work}/{k}.pkl', 'rb')), F, rig, bones, [body, (x, G.tri)], dict(cls=parts.CLS['GB'], pat=parts.PAT['WOOL'], rough=.93, grp=grp, **(dict(arms=1, over=['tunic_long', 'tunic_short'], gap=.0015) if k == 'mantle' else dict(head=1, joint=headj('man'), over=['kerchief', 'head_woman'] if k == 'veil' else ['head_man', 'scalp_short_man'], gap=.002))), head=k != 'mantle')
for i, k in enumerate(('migbaat', 'mitznefet')):
    if do(k):
        parts.hat(k, out, headgear.wound(F['eye'], F['hs'], k), bones, cloth, (.02 + .22 * i, .87), dict(cls=parts.CLS['GA'], pat=parts.PAT['CLOTH'], rough=.86, grp=0))
for n, a in (('skinCol', skc), ('skinNrm', skn), ('cloth', cloth)):
    np.save(f'{out}/{n}.npy', a)
    image_write(f'{out}/{n}.png', a)
