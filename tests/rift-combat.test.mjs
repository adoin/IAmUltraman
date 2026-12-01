import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ARENA,BattleEngine,CREATURES,MOVES,WAVES} from '../src/combat.js';
import {chooseScreenTarget} from '../src/targeting.js';

function battleOf() {
  const events = [];
  const battle = new BattleEngine(event => events.push(event),{endless:false,random:()=>.7});
  battle.start();
  return {battle,events};
}
function step(battle,seconds) {
  for (let elapsed=0;elapsed<seconds;elapsed+=.02) battle.update(.02);
}

test('punch and kick preserve the selected side and differ in impact and knockback',() => {
  const {battle,events} = battleOf();
  const target = battle.target;
  target.distance = 3.1;
  target.readyAt = Infinity;
  assert.equal(battle.act('punch','left'),true);
  assert.equal(battle.act('kick','right'),false);
  step(battle,.39);
  assert.equal(target.hp,CREATURES[target.kind].hp-MOVES.punch.damage);
  assert.equal(battle.act('kick','right'),true);
  step(battle,.29);
  assert.equal(target.hp,CREATURES[target.kind].hp-MOVES.punch.damage-MOVES.kick.damage);
  assert.ok(target.distance>4);
  assert.deepEqual(events.filter(event => event.type==='hit').map(event => [event.action.kind,event.action.side]),
    [['punch','left'],['kick','right']]);
});

test('long-range seal launches before impact and rejected casts preserve other cooldowns',() => {
  const {battle,events} = battleOf();
  assert.equal(battle.act('lance','left',true),true);
  assert.equal(battle.act('burst'),false);
  assert.equal(battle.cooldown('burst'),0);
  const target = battle.target;
  step(battle,.27);
  assert.equal(events.some(event => event.type==='launch'),true);
  assert.equal(target.hp,CREATURES[target.kind].hp);
  step(battle,.3);
  assert.equal(target.hp,CREATURES[target.kind].hp-MOVES.lance.damage);
  step(battle,.16);
  assert.equal(battle.act('lance'),false);
});

test('close range reserves seals until a kick opens distance without consuming cooldown',() => {
  const {battle,events} = battleOf();
  const target = battle.target;
  target.distance = 2.9;
  target.readyAt = Infinity;
  assert.equal(battle.act('pulse'),false);
  assert.equal(battle.cooldown('pulse'),0);
  assert.equal(events.at(-1).type,'range-blocked');
  battle.act('kick','left');
  step(battle,.63);
  assert.equal(battle.act('pulse','right',true),true);
});

test('movement changes melee distance, is bounded, and is frozen with combat',() => {
  const {battle} = battleOf();
  const enemy = battle.target;
  enemy.readyAt = enemy.staggerUntil = Infinity;
  assert.ok(battle.rangeTo(enemy)>MOVES.kick.reach);
  battle.setMovement(0,1);
  step(battle,1.3);
  assert.ok(battle.rangeTo(enemy)<MOVES.kick.reach);
  step(battle,3);
  assert.ok(battle.player.depth<=enemy.distance-1.55+1e-8);
  battle.setMovement(1,-1);
  step(battle,7);
  assert.deepEqual(battle.player,{x:ARENA.halfWidth,depth:ARENA.nearDepth});
  battle.paused = true;
  battle.setMovement(-1,1);
  step(battle,1);
  assert.deepEqual(battle.player,{x:ARENA.halfWidth,depth:ARENA.nearDepth});
});

test('chosen screen targets stay locked and an empty landing cannot hit a different creature',() => {
  const {battle,events} = battleOf();
  battle.spawnWave();
  const [left,right,far] = battle.enemies;
  battle.enemies.forEach(enemy => {enemy.readyAt=enemy.staggerUntil=Infinity;});
  assert.notEqual(battle.target,right);
  assert.equal(battle.act('pulse','right',true,{target:right,point:{x:.81,y:.62}}),true);
  step(battle,.65);
  assert.ok(right.hp<CREATURES[right.kind].hp);
  assert.equal(left.hp,CREATURES[left.kind].hp);
  assert.equal(far.hp,CREATURES[far.kind].hp);
  assert.equal(battle.act('lance','left',true,{target:null,point:{x:.1,y:.1}}),true);
  step(battle,.7);
  assert.ok(events.some(event=>event.type==='miss' && event.action.kind==='lance'));
  assert.equal(left.hp,CREATURES[left.kind].hp);
});

test('screen bounds distinguish both sides, height, occlusion and assistance',() => {
  const box = (name,left,top,right,bottom,depth,contact=null) => ({name,bounds:{left,top,right,bottom},depth,contact});
  const left = box('left',.12,.34,.34,.66,8);
  const right = box('right',.68,.34,.89,.66,9);
  const low = box('low',.42,.61,.56,.81,7);
  assert.equal(chooseScreenTarget({x:.2,y:.5},[left,right,low],0),left);
  assert.equal(chooseScreenTarget({x:.77,y:.5},[left,right,low],0),right);
  assert.equal(chooseScreenTarget({x:.49,y:.76},[left,right,low],0),low);
  assert.equal(chooseScreenTarget({x:.49,y:.25},[left,right,low],.08),null);
  assert.equal(chooseScreenTarget({x:.62,y:.5},[left,right,low],.08),right);
  const close = {...right,depth:3,contact:true};
  assert.equal(chooseScreenTarget({x:.77,y:.5},[{...right,contact:true},close],0),close);
});

test('burst and arc chain hit clustered creatures only; waves spawn several independently tracked enemies',() => {
  const {battle,events} = battleOf();
  battle.spawnWave();
  assert.equal(battle.enemies.length,3);
  battle.enemies.forEach((enemy,index) => {
    enemy.distance = index===2?17:8;
    enemy.readyAt = Infinity;
  });
  assert.equal(battle.act('chain','right',true),true);
  step(battle,.57);
  assert.equal(events.filter(event => event.type==='hit').length,2);
  assert.equal(battle.enemies[2].hp,CREATURES[battle.enemies[2].kind].hp);
});

test('mundane threats dodge, surge needs guard, and open menus freeze combat time',() => {
  const {battle} = battleOf();
  const enemy = battle.target;
  battle.resolveAttack(enemy,{kind:'heavy',aim:0});
  assert.ok(battle.hp<100);
  battle.setDefense(false,1);
  const before = battle.hp;
  battle.resolveAttack(enemy,{kind:'shot',aim:-.8});
  assert.equal(battle.hp,before);
  assert.equal(battle.stats.dodged,1);
  battle.setDefense(true,1);
  battle.resolveAttack(enemy,{kind:'surge',aim:-.8});
  assert.equal(battle.stats.blocked,1);
  assert.equal(battle.hp,before);
  battle.paused = true;
  step(battle,8);
  assert.equal(battle.time,0);
  assert.equal(battle.act('pulse'),false);
});

test('all configured waves can clear and replay resets score',() => {
  const {battle} = battleOf();
  for (let index=0;index<WAVES.length;index++) {
    battle.enemies.forEach(enemy => {enemy.hp=0;enemy.deadAt=battle.time;});
    step(battle,1.4);
  }
  assert.equal(battle.status,'cleared');
  battle.start();
  assert.equal(battle.wave,1);
  assert.equal(battle.status,'playing');
  assert.equal(battle.stats.hits,0);
});

test('alternating melee, seals and defense clears a complete high-pressure run',() => {
  const {battle} = battleOf();
  battle.difficulty = 'intense';
  let lastSide = 1;
  let meleeCount = 0;
  while (battle.status==='playing' && battle.time < 230) {
    if (battle.progression.draft) battle.progression.choose(0);
    const threat = battle.enemies.find(enemy => enemy.attack)?.attack;
    if (threat?.kind==='surge') {
      battle.setDefense(true,lastSide);
    } else if (threat) {
      lastSide = threat.aim > 0 ? -1 : 1;
      battle.setDefense(false,lastSide);
    } else {
      battle.setDefense(false,0);
      const target = battle.target;
      if (target && !battle.action) {
        if (target.distance < 3.35) {
          battle.act(meleeCount++%2 ? 'kick' : 'punch');
        } else {
          for (const kind of ['burst','lance','chain','pulse']) {
            if (battle.act(kind,'right',true)) break;
          }
        }
      }
    }
    battle.update(.02);
  }
  assert.equal(battle.status,'cleared');
  assert.equal(battle.stats.kills,WAVES.flat().length);
  assert.ok(battle.stats.dodged>0 && battle.stats.blocked>0);
});
