import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BattleEngine} from '../src/combat.js';
import {FIRE} from '../src/progression.js';

function arena(hero='warden') {
  const events=[];
  const b=new BattleEngine(e=>events.push(e),{random:()=>.999});
  b.hero=hero;b.start();b.spawnWave();
  for(const [i,e] of b.enemies.entries())Object.assign(e,{hp:500,maxHp:500,x:i*2,distance:3,arrivalAt:Infinity});
  return {b,r:b.progression.ranks,events,enemies:b.enemies};
}
const strike=(b,e,kind)=>b.strike({kind,target:e,side:'right'},e,10);

test('fire starts immediately, stacks faster on basic attacks and erupts before another skill',()=>{
  const {b,r,events,enemies:[target,near,far]}=arena();
  r.ember=1;far.x=5;
  strike(b,target,'pulse');
  assert.equal(target.hp,484);assert.equal(target.burn.stacks,1);
  b.update(.25);assert.equal(target.hp,480);
  strike(b,target,'punch');
  assert.equal(target.hp,446);assert.equal(target.burn,null);
  assert.ok(near.hp<500 && near.hp>500-FIRE.blast);assert.equal(near.burn.stacks,1);
  assert.equal(far.hp,500);assert.equal(far.burn,null);
  assert.deepEqual(events.filter(e=>e.type==='fire-damage' && e.enemy===target).map(e=>e.source),['ignite','tick','blast']);
});
test('a lethal first hit spreads fire, collateral deaths give exactly one reward without recursive explosions',()=>{
  const {b,r,events,enemies:[a,c,d]}=arena('saint');r.ember=1;
  a.hp=1;c.hp=1;d.x=5;
  strike(b,a,'fistBlade');
  assert.equal(c.hp,0);assert.equal(d.hp,500);
  assert.equal(events.filter(e=>e.type==='fire-burst').length,1);
  assert.equal(b.stats.kills,2);assert.equal(b.progression.drops.filter(e=>e.kind==='experience').length,2);
  assert.equal(b.intent,1);assert.equal(b.stats.hits,1);
});
test('all direct area hits resolve before fire bursts and one volley cannot farm brands',()=>{
  const {b,r,enemies,events}=arena('saint');r.ember=2;
  enemies[0].hp=1;b.hit({kind:'sweep',target:enemies[0]});
  assert.equal(events.filter(e=>e.type==='hit').length,3);
  assert.ok(events.findLastIndex(e=>e.type==='hit')<events.findIndex(e=>e.type==='fire-burst'));
  const target=enemies[1];target.burn=null;target.hp=500;
  const volley={kind:'rain',target};
  const prev=events.length,intent=b.intent;
  for(let i=0;i<24;i++)b.strike(volley,target,1);
  assert.equal(target.burn.stacks,1);assert.equal(b.intent,intent);
  assert.equal(events.slice(prev).filter(e=>e.type==='fire-damage' && e.source==='ignite').length,1);
});
test('burn catch-up honors expiration, paused drafts and lethal ticks',()=>{
  const {b,r,enemies:[a,c],events}=arena();r.ember=1;
  strike(b,a,'punch');assert.equal(a.burn.stacks,2);
  const hp=a.hp;b.progression.gainExperience(b.progression.goal);b.update(2);assert.equal(a.hp,hp);
  b.progression.choose(0);b.update(4);
  assert.equal(a.hp,hp-6*8);assert.equal(a.burn,null);
  c.hp=19;strike(b,c,'pulse');b.update(.26);
  assert.equal(c.hp,0);assert.ok(events.some(e=>e.type==='fire-burst'&&e.enemy===c));
});
test('precision guarantees the third basic hit, force breaks a heavy windup, and basics fuel hero resources',()=>{
  for(const [hero,kind] of [['warden','punch'],['saint','fistBlade']]){
    const {b,r,enemies:[enemy],events}=arena(hero);
    r.precision=1;r.force=1;
    enemy.attack={kind:'heavy',phase:'windup',age:0,windup:3,travel:.5};
    if(hero==='warden'){r.fastCharge=1;b.progression.capacitor.stored=0;}
    else {r.tempo=2;b.cooldowns.cleave=4;b.cooldowns.rain=5;}
    for(let i=0;i<3;i++)strike(b,enemy,kind);
    const hits=events.filter(e=>e.type==='hit');
    assert.deepEqual(hits.map(e=>e.critical),[false,false,true]);
    assert.deepEqual(hits.map(e=>e.damage),[14,14,28]);assert.equal(hits[0].forceBreak,true);
    assert.equal(enemy.attack,null);
    if(hero==='warden')assert.equal(b.progression.capacitor.stored,.75);
    else {assert.ok(Math.abs(b.cooldowns.cleave-2.2)<1e-7);assert.equal(b.cooldowns.rain,5);}
  }
});
test('upgraded block retaliates only on a paid block',()=>{
  const {b,r,enemies:[e],events}=arena();r.aegis=2;
  b.setDefense(true);b.resolveAttack(e,{kind:'shot'});
  assert.equal(e.hp,468);assert.ok(events.some(e=>e.type==='shield-retort'&&e.damage===32));
  b.setDefense(false);b.resolveAttack(e,{kind:'surge'});assert.equal(e.hp,468);
});
