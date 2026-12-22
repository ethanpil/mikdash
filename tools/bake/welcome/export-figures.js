// in the page (after capture.part.js): one posed figure of every kind the picture needs, laid out in a grid
if(!window.__lib){
const L=[];const add=(tag,role,pose,n,o={})=>{for(let i=0;i<n;i++)L.push({tag,role,pose,i,n,...o})};
add('walk','israelite','walk',16);add('walk','woman','walk',10);add('walk','child','walk',6);add('walk','elder','walk',4);add('stand','israelite','stand',10);add('stand','woman','stand',8);add('stand','child','stand',4);add('stand','elder','stand',4);
add('kwalk','kohen','walk',6);add('kstand','kohen','stand',6);add('kcarry','kohen','carry_walk',2,{prop:'mizrak_gold'});add('kcarry','kohen','carry_limbs_walk',2,{prop:'limb'});add('kwood','kohen','carry_shoulder_walk',2,{prop:'log'});
add('lstand','levi','stand',3);add('lwalk','levi','walk',3);add('sing','levi','sing',4);add('kinnor','levi','play_kinnor',2,{prop:'kinnor'});add('nevel','levi','play_nevel',2,{prop:'nevel'});add('trumpet','kohen','blow_trumpet',2,{prop:'trumpet'});
add('basket','israelite','carry_walk',4,{prop:'basket'});add('basket','woman','carry_walk',3,{prop:'basket'});add('jug','israelite','carry_walk',3,{prop:'wine_jug'});add('wood','israelite','carry_shoulder_walk',3,{prop:'log'});add('birds','woman','carry_walk',2,{prop:'bird_cage_pigeons'});add('dove','israelite','carry_walk',2,{prop:'dove_held'});
add('point','israelite','point',2);add('sit','israelite','sit',5);add('sit','elder','sit',2);add('sit','woman','sit',3);add('floor','israelite','sit_floor',4);add('floor','woman','sit_floor',2);add('bow','israelite','bow',3);add('prostrate','israelite','prostrate',4);add('call','israelite','call',1);
add('led','israelite','lead_walk',2,{an:'lamb'});add('led','israelite','lead_walk',1,{an:'ram'});add('led','israelite','lead_walk',1,{an:'goat'});add('led','israelite','lead_walk',2,{an:'ewe'});add('led','israelite','lead_walk',1,{an:'she_goat'});add('led','israelite','lead_walk',2,{an:'bull'});add('ledstand','israelite','lead',2,{an:'lamb'});
for(const [k,n] of [['lamb',4],['ewe',4],['goat',3],['she_goat',3],['ram',2],['bull',2]]){add('awalk',k,'walk',n,{animal:1});add('astand',k,'stand',Math.ceil(n/2),{animal:1});add('agraze',k,'graze',Math.ceil(n/2),{animal:1})}
add('alie','ewe','lie',2,{animal:1});add('bird','pigeon','stand',2,{animal:1});add('bird','dove','peck',2,{animal:1});add('birdfly','dove','fly',5,{animal:1});
window.__lib=L;L.forEach((e,i)=>{e.gx=i%14;e.gy=Math.floor(i/14);e.X=200+e.gx*14;e.Y=200+e.gy*14;const ph=(e.i+.5)/e.n;
 if(e.animal){const a=P.spawnAnimal(e.role,{seed:4000+i*7});a.setPose(e.pose,/walk|fly/.test(e.pose)?ph:undefined);a.setSite(e.X,e.Y,500).setHeading(0);e.a=a}
 else{const a=P.spawn({role:e.role,seed:3000+i*13});a.setPose(e.pose,/walk/.test(e.pose)?ph:undefined);if(e.prop)a.setProp(e.prop);a.setSite(e.X,e.Y,500).setHeading(0);e.a=a;
  if(e.an){const b=P.spawnAnimal(e.an,{seed:7000+i});b.setPose(e.pose==='lead'?'stand_led':'walk_led',ph);b.setSite(e.X,e.Y-(e.an==='bull'?5.2:3.4),500).setHeading(0);b.setLead(a,'right');e.b=b}}});
}
const L=window.__lib;view(291,300,500,120,0);await frames(6);await new Promise(r=>setTimeout(r,6000));await frames(6);
window.__grab=grab;const r=await grab('lib',L.map(({a,b,...e})=>e));return {r,st:sys.stats,n:L.length}
