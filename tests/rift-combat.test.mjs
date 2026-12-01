import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BattleEngine,CREATURES,MOVES,WAVES} from '../src/combat.js';

function battleOf() {
  const events = [];
  const battle = new BattleEngine(event => events.push(event));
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
  while (battle.active && battle.time < 230) {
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
