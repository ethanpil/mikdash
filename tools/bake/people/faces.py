"""The cast's bodies as mixtures of MakeHuman's targets, how each face varies from man to man (DELTA: the mean face plus or
minus it, by the figure's face-shape weight), and the painting's options (head.py)."""
M='macrodetails/'
def macro(age,cau=.8,asi=.05,afr=.15,muscle='averagemuscle',weight='averageweight',sex='male'):
  d={}
  for a,k in age.items():
    d[f'{M}universal-{sex}-{a}-{muscle}-{weight}']=k
    for r,w in (('caucasian',cau),('asian',asi),('african',afr)): d[f'{M}{r}-{sex}-{a}']=k*w
  return d
MIX={
 'base':macro({'young':1}),
 'mature':{**macro({'young':.65,'old':.35}),'nose/nose-hump-incr':.5,'nose/nose-scale-vert-incr':.25,'forehead/forehead-trans-backward':.2},
 'elder':{**macro({'young':.15,'old':.85}),'nose/nose-hump-incr':.6,'nose/nose-point-down':.4},
 'youth':macro({'young':.7,'child':.3}),
 'child':macro({'child':1}),
 'woman':macro({'young':.85,'old':.15},sex='female'),
}
DELTA={'mature':{'nose/nose-hump-incr':.35,'nose/nose-scale-vert-incr':.3,'chin/chin-width-incr':.3,'lr:cheek/cheek-bones-incr':.4,'head/head-rectangular':.35,'eyebrows/eyebrows-trans-forward':.4,'mouth/mouth-scale-horiz-incr':.3,'head/head-fat-incr':.25}}
HO={}
# the lids as open as a calm man's: about 9 mm (as the targets leave them they stand 6 mm apart, half over the pupil)
for k, w in dict(mature=.42, elder=.38, woman=.06, youth=.34).items():
  MIX[k].update({f'lr:eyes/eye-height{j}-incr': w for j in (1, 2, 3)})
HO.update({'mature':{'beard':.034,'hair':.007}})
DELTA.update({
 'elder':{'nose/nose-scale-vert-incr':.3,'chin/chin-width-incr':.3,'lr:cheek/cheek-bones-incr':.4,'head/head-rectangular':.3,'mouth/mouth-scale-horiz-incr':.3},
 'woman':{'nose/nose-scale-vert-incr':.25,'lr:cheek/cheek-bones-incr':.3,'head/head-fat-incr':.25,'mouth/mouth-scale-horiz-incr':.25},
 'youth':{'nose/nose-scale-vert-incr':.25,'chin/chin-width-incr':.25,'head/head-fat-incr':.25,'mouth/mouth-scale-horiz-incr':.25},
})
HO.update({
 'elder':{'age':1.0,'lines':1.35,'hairline':.088,'brow_w':1.15},
 'woman':{'age':.12,'lines':.25,'brow_w':.7,'man':0,'hair_shown':0},
 'youth':{'age':0.,'lines':.05,'brow_w':.72,'man':0},
})
