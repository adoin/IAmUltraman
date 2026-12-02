import test from 'node:test';
import assert from 'node:assert/strict';
import {BattleEngine} from '../src/combat.js';
import {PalmGestures} from '../src/palm-gestures.js';

function encounter(){
  const b=new BattleEngine();b.hero='sweetheart';b.start();b.wave=1;b.spawnWave();
  for(const [i,e] of b.enemies.entries())Object.assign(e,{hp:1000,maxHp:1000,x:i*1.2,distance:5,arrivalAt:Infinity});
  return b;
}
function cast(b,kind,options){assert.ok(b.act(kind,'left',false,options));for(let i=0;i<80;i++)b.update(.016);}
test('control once per cast, swept collisions, gather, lift and spend all candy',()=>{
  const b=encounter(),[a,c,d]=b.enemies;
  assert.equal(b.act('starfall'),false);assert.equal(b.act('sweep'),false);assert.equal(b.act('pulse'),false);
  a.attack={phase:'windup',age:0,windup:10};cast(b,'lift',{target:a});
  assert.equal(a.attack,null);assert.ok(a.lift.end>b.time);assert.equal(b.cores,1);
  cast(b,'push',{target:a,direction:1});assert.ok(a.x>3 && c.hp<1000 && d.hp<1000);assert.equal(b.cores,2);
  cast(b,'gather',{target:c});assert.ok(Math.abs(a.x-d.x)<1.4);assert.equal(b.cores,3);
  cast(b,'lift',{target:d});assert.equal(b.cores,3);
  const hp=c.hp;cast(b,'starfall',{target:c});assert.equal(b.cores,0);assert.ok(hp-c.hp>=140);
  cast(b,'punch');cast(b,'kick');assert.equal(b.cores,0);
  assert.ok(b.enemies.every(e=>Number.isFinite(e.hp)));b.start();assert.equal(b.cores,0);
});
test('palm motion uses open fingers, signed screen displacement and two-hand priority',()=>{
  function gesture(a,b,open=[0],gap=150){
    const g=new PalmGestures(),screen=[{x:.3,y:.4},{x:.7,y:.4}],hands=open.map(i=>({wrist:screen[i],palm:true}));
    const sample=(positions,t)=>g.update(positions.map(([x,y])=>({x,y})),screen,hands,t);
    sample(a,0);return sample(b,gap);
  }
  assert.equal(gesture([[0,.6],[1,.4]],[[0,0],[1,.4]]).action,'lift');
  assert.equal(gesture([[0,.6],[1,.4]],[[0,0],[1,.4]],[0,1]).action,'lift');
  assert.equal(gesture([[0,.4],[1,.4]],[[-.6,.4],[1,.4]],[0],760).action,'push');
  assert.equal(gesture([[0,.4],[1,.4]],[[-.6,.4],[1,.4]],[0],1200).action,null);
  const push=gesture([[0,.4],[1,.4]],[[-.6,.4],[1,.4]]);assert.equal(push.action,'push');assert.equal(push.direction,1);
  assert.equal(gesture([[-1,.4],[1,.4]],[[-.22,.4],[.22,.4]],[0,1]).action,'gather');
  assert.equal(gesture([[-.6,-.7],[.6,-.7]],[[-.6,.2],[.6,.2]],[0,1]).action,'starfall');
  assert.equal(gesture([[0,.6],[1,.4]],[[0,0],[1,.4]],[]).action,null);
});

test('an earlier single open hand cannot steal a two-palm gathering gesture',()=>{
  const g=new PalmGestures(),screen=[{x:.3,y:.4},{x:.7,y:.4}];
  const sample=(left,right,open,time)=>g.update([{x:left,y:.4},{x:right,y:.4}],screen,
    open.map(i=>({wrist:screen[i],palm:true})),time);
  sample(-1.2,1,[0],0);sample(-1,1,[0,1],120);
  assert.equal(sample(-.22,.22,[0,1],270).action,'gather');
});

test('the play mesh has weighted limbs and a separate head beneath the hat',async()=>{
  const {readFile}=await import('node:fs/promises');
  const glb=await readFile(new URL('../public/models/heroes/sweetheart.glb',import.meta.url));
  const model=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)));
  assert.ok(glb.length<3000000);
  const nodes=model.skins[0].joints.map(i=>model.nodes[i].name);
  for(const bone of ['Head','Torso','Pelvis',...['L','R'].flatMap(s=>['Upper','Fore','Palm','Thigh','Shin','Toe','Coat'].map(n=>n+s))])assert.ok(nodes.includes(bone));
  for(const p of model.meshes.flatMap(m=>m.primitives)){
    assert.ok('WEIGHTS_0' in p.attributes && 'JOINTS_0' in p.attributes);
    assert.ok(model.accessors[p.indices].count/3<=29000);
  }
});
