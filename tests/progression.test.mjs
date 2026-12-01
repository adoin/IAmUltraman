import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BattleEngine,WAVES} from '../src/combat.js';
import {DRAFT_TIME,DROP_TIME,WARD_INTERVAL,MANA_COST} from '../src/progression.js';
import {UpgradeGestureHold,UPGRADE_GESTURES} from '../src/upgrade-gestures.js';

const setup = (random=()=>.9) => {
  const events = [];
  const battle = new BattleEngine(event=>events.push(event),{random});
  battle.start();
  const enemy = battle.target;
  enemy.readyAt = enemy.staggerUntil = Infinity;
  return {battle,enemy,events,progress:battle.progression};
};

test('experience lands after its animation, creates three distinct choices and freezes the battle',()=>{
  const {battle,enemy,progress,events}=setup();
  enemy.hp = 1;
  assert.equal(battle.act('pulse','right',true),true);
  battle.update(.45);
  assert.equal(enemy.hp,0);
  assert.equal(progress.experience,0);
  assert.equal(progress.drops[0].kind,'experience');
  battle.update(DROP_TIME+.02);
  assert.equal(progress.level,2);
  assert.equal(new Set(progress.draft.options).size,3);
  const time=battle.time;
  const chosen=progress.draft.options[2];
  battle.update(DRAFT_TIME-.1);
  assert.equal(battle.time,time);
  assert.equal(battle.act('punch'),false);
  battle.update(.2);
  assert.equal(progress.draft,null);
  assert.equal(progress.ranks[chosen],1);
  assert.equal(events.at(-1).source,'timeout');
  assert.equal(progress.choose(0),false);
  assert.equal(battle.active,true);
});

test('manual choices can repeatedly stack after any number of levels',()=>{
  const {progress}=setup(()=>0);
  for(let rank=1;rank<=125;rank++){
    progress.gainExperience(progress.goal);
    assert.equal(progress.draft.options[0],'ember');
    assert.equal(progress.choose(0,'gesture'),true);
    assert.equal(progress.ranks.ember,rank);
  }
  assert.equal(progress.level,126);
});

test('burn deals timed damage, critical hits multiply damage and spent mana recovers',()=>{
  const {battle,enemy,progress,events}=setup(()=>0);
  progress.ranks.ember = 2;
  progress.ranks.precision = 1;
  const initial=enemy.hp;
  assert.equal(battle.act('pulse','right',true),true);
  assert.equal(progress.mana,100-MANA_COST.pulse);
  battle.update(.45);
  const hit=events.find(event=>event.type==='hit');
  assert.equal(hit.critical,true);
  assert.ok(hit.damage>46);
  assert.equal(enemy.hp,initial-hit.damage);
  battle.update(.51);
  assert.equal(enemy.hp,initial-hit.damage-4);
  assert.ok(progress.mana>100-MANA_COST.pulse);
  assert.ok(events.some(event=>event.type==='burn'));
});

test('damage resets ward timing, wards stack, and remote drops require no travel',()=>{
  const {battle,enemy,progress,events}=setup();
  battle.update(WARD_INTERVAL-.5);
  battle.resolveAttack(enemy,{kind:'heavy',aim:0});
  const hurt=battle.hp;
  battle.update(.6);
  assert.equal(progress.drops.length,0);
  battle.update(WARD_INTERVAL);
  assert.equal(progress.drops[0].kind,'ward');
  battle.update(DROP_TIME+.01);
  assert.equal(progress.barrier,1);
  battle.update(WARD_INTERVAL+DROP_TIME+.02);
  battle.update(DROP_TIME+.01);
  assert.equal(progress.barrier,2);
  battle.resolveAttack(enemy,{kind:'surge',aim:0});
  assert.equal(progress.barrier,1);
  assert.equal(battle.hp,hurt);
  assert.equal(events.at(-1).outcome,'ward-block');
  for(let count=0;count<150;count++) progress.drop('flow',battle.time,2500,-2500);
  battle.update(DROP_TIME+.01);
  assert.ok(Math.abs(progress.regenBonus-120)<1e-6);
  assert.equal(progress.drops.length,0);
});

test('endless waves recycle formations and scale enemy health past the final boss',()=>{
  const {battle}=setup();
  const initial=battle.target.maxHp;
  for(let index=0;index<WAVES.length*25;index++) battle.spawnWave();
  assert.equal(battle.wave,WAVES.length*25+1);
  assert.equal(battle.status,'playing');
  assert.ok(battle.target.maxHp>initial*4);
});

test('a hand already held when the menu opens does not select until released',()=>{
  const hold=new UpgradeGestureHold();
  for(const [index,gesture] of UPGRADE_GESTURES.entries()){
    hold.reset();
    assert.equal(hold.update(gesture,0).index,-1);
    assert.equal(hold.update(gesture,200).progress,0);
    hold.update(null,250);
    assert.equal(hold.update(gesture,300).index,index);
    assert.ok(hold.update(gesture,520).progress<1);
    assert.equal(hold.update(gesture,730).progress,1);
  }
  hold.reset();
  hold.update(null,0);
  hold.update('Victory',100);
  assert.equal(hold.update('Victory',550).progress,0);
});
