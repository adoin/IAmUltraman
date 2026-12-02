import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {BattleEngine} from '../src/combat.js';
import {swordHand,SwordGestures} from '../src/sword-gestures.js';

function saint(){
  const events=[];
  const b=new BattleEngine(e=>events.push(e));b.hero='saint';b.start();b.spawnWave();
  for(const e of b.enemies){e.readyAt=Infinity;e.hp=e.maxHp=1100;}
  return {b,events};
}
const tick=(b,seconds)=>{for(let i=0;i<Math.ceil(seconds*100);i++)b.update(.01);};

test('both hands and feet launch independent ranged blades that build intent only on impact',()=>{
  const {b,events}=saint(),target=b.enemies[0];target.distance=12;
  for(const side of ['left','right'])for(const input of ['punch','kick']){
    const kind=input==='punch'?'fistBlade':'heelBlade',prior=b.intent,hp=target.hp;
    assert.ok(b.act(input,side,true,{target}));
    tick(b,.18);assert.equal(b.intent,prior);assert.equal(target.hp,hp);
    assert.equal(events.filter(e=>e.type==='launch').at(-1).action.side,side);
    tick(b,.40);assert.equal(b.intent,prior+1);
    assert.equal(events.filter(e=>e.type==='hit').at(-1).action.kind,kind);assert.ok(target.hp<hp);
  }
  assert.equal(b.progression.capacitor,null);
  b.intent=10;assert.ok(b.act('punch','right',false,{target}));tick(b,.5);assert.equal(b.intent,10);
});

test('sweep hits and repels every foe, cleave cancels an incoming attack and stuns',()=>{
  const {b}=saint(),depth=b.enemies.map(e=>e.distance);
  assert.equal(b.act('pulse'),false);assert.equal(b.act('rain'),false);
  assert.ok(b.act('sweep','left',true,{target:null}));
  tick(b,.47);
  assert.equal(b.intent,3);
  for(const [i,e] of b.enemies.entries()) {assert.equal(e.hp,1062);assert.ok(e.distance>depth[i]+2);}
  const victim=b.enemies[1];
  victim.attack={kind:'heavy',phase:'windup',age:0,windup:3,travel:1};
  assert.ok(b.act('cleave','right',true,{target:victim}));
  tick(b,.3);assert.equal(victim.attack,null);assert.ok(victim.staggerUntil>b.time+1.3);
});
test('counter reflects every attack inside one second, and leaves damage outside it intact',()=>{
  const {b}=saint(),e=b.enemies[0];
  assert.ok(b.act('counter'));b.resolveAttack(e,{kind:'surge'});tick(b,.90);
  b.resolveAttack(e,{kind:'shot',lane:0});assert.equal(b.hp,100);assert.equal(b.intent,2);
  assert.equal(e.hp,1062);tick(b,.12);b.resolveAttack(e,{kind:'surge'});assert.ok(b.hp<100);
});
test('ten intent schedules exactly 100 swords, and retargets to the weakest surviving unit at impact',()=>{
  const {b,events}=saint();
  // Two early kills open a random upgrade draft. Keep the last target alive even after a damage upgrade.
  b.enemies[1].hp=b.enemies[1].maxHp=100000;
  b.enemies[2].hp=8;b.enemies[0].hp=65;b.intent=10;
  assert.ok(b.act('rain','right',true,{target:null}));assert.equal(b.intent,0);
  for(let i=0;i<340;i++) {
    if (b.progression.draft) b.progression.choose(0,'test');
    b.update(.01);
  }
  const hits=events.filter(e=>e.type==='hit'&&e.action.kind==='rain');
  assert.equal(events.filter(e=>e.type==='blade-fall').length,100);
  assert.equal(hits.length,100);
  assert.deepEqual(hits.slice(0,3).map(e=>e.enemy.id),[b.enemies[2].id,b.enemies[2].id,b.enemies[0].id]);
  assert.equal(b.intent,0);
});

test('sword tracking requires an observed sign, accepts either hand and separates chop from a held sky point',()=>{
  const sensor=new SwordGestures(),screen=[{x:.35,y:.46},{x:.66,y:.44}];
  const update=(xs,ys,signs,vertical,time)=>sensor.update(xs.map((x,i)=>({x,y:ys[i]})),screen,
    screen.map((w,i)=>({wrist:w,sign:signs[i],vertical:vertical[i]})),time,true).action;
  assert.equal(update([0,0],[.4,.4],[false,false],[0,0],100),null);
  assert.equal(update([-.8,.8],[.4,.4],[false,false],[0,0],200),null);
  for(const i of [0,1]){
    sensor.reset();const signs=[false,false];signs[i]=true;
    update([0,0],[.4,.4],signs,[0,0],100);
    assert.equal(update([-.73,.73],[.42,.42],signs,[0,0],210),'sweep');
  }
  sensor.reset();update([0,0],[-.8,.4],[true,false],[-1,0],100);
  assert.equal(update([0,0],[.07,.4],[true,false],[-.2,0],280),'cleave');
  sensor.reset();update([0,0],[-.8,.4],[true,false],[-1,0],100);
  assert.equal(update([0,0],[-.8,.4],[true,false],[-1,0],570),'rain');
  assert.equal(update([0,0],[-.8,.4],[true,false],[-1,0],940),null);
  sensor.reset();assert.equal(update([-.17,.17],[.2,.36],[true,true],[-1,1],100),'counter');
});

test('finger classifier distinguishes two extended fingers from an open palm or fist',()=>{
  const hand=Array.from({length:21},()=>({x:.5,y:.7,z:0}));
  for(const [i,x,fold] of [[5,.46,false],[9,.49,false],[13,.52,true],[17,.55,true]]){
    for(let j=0;j<4;j++)hand[i+j]={x,y:(fold?[.6,.57,.61,.64]:[.6,.55,.51,.47])[j],z:0};
  }
  assert.equal(swordHand(hand,640,480).sign,true);
  const palm=hand.map(p=>({...p}));
  for(const i of [13,17])for(let j=0;j<4;j++)palm[i+j].y=[.6,.55,.51,.47][j];
  assert.equal(swordHand(palm,640,480).sign,false);
  for(const i of [5,9])for(let j=0;j<4;j++)hand[i+j].y=[.6,.57,.61,.64][j];
  assert.equal(swordHand(hand,640,480).sign,false);
});
test('web hero includes head-bound golden eye surfaces and the approved rigged pose clips',async()=>{
  const bytes=await readFile(new URL('../public/models/heroes/sword-saint.glb',import.meta.url));
  const g=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
  const joints=g.skins[0].joints.map(i=>g.nodes[i].name);
  for(const side of ['L','R'])for(const part of ['Wrist','Thigh','Shin','Ankle'])assert.ok(joints.includes(part+side));
  for(const eye of ['EyeLightL','EyeLightR']){
    const node=g.nodes.find(n=>n.name===eye);assert.ok(g.skins[node.skin]);
    assert.ok(g.meshes[node.mesh].primitives[0].attributes.WEIGHTS_0!==undefined);
  }
  assert.deepEqual(g.animations.map(a=>a.name).sort(),['cleave','counter','float','rain','sweep']);
  assert.ok(bytes.length<3_000_000);
});
