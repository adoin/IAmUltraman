import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ARENA,BattleEngine,CREATURES,DODGE,MOVES,WAVES} from '../src/combat.js';
import {chooseScreenTarget,resolveAttackTarget} from '../src/targeting.js';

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

test('all seals can hit nearby foes from the edge lane',() => {
  for (const kind of ['pulse','lance','burst','chain']) {
    const {battle} = battleOf();
    battle.setLane(-1);
    const target=battle.target;
    target.x=battle.player.x;
    target.distance=ARENA.clearance;
    target.readyAt=target.staggerUntil=Infinity;
    assert.equal(battle.act(kind,'right',true,{target}),true);
    step(battle,.8);
    assert.equal(target.hp,target.maxHp-MOVES[kind].damage);
    assert.equal(battle.player.lane,-1);
  }
});

test('three lanes are discrete and dodge returns to the same lane',() => {
  const {battle} = battleOf();
  assert.equal(battle.setLane(-1),true);
  assert.equal(battle.setLane(2),false);
  assert.equal(battle.dodge(1),true);
  step(battle,DODGE.duration/2);
  assert.ok(battle.eyeX>battle.player.x+.5);
  assert.equal(battle.setLane(1),false);
  assert.deepEqual(battle.player,{lane:-1,x:-ARENA.laneSpacing});
  step(battle,DODGE.duration/2+.03);
  assert.equal(battle.eyeX,-ARENA.laneSpacing);
  assert.equal(battle.dodge(-1),false);
  battle.paused = true;
  assert.equal(battle.setLane(0),false);
  assert.deepEqual(battle.player,{lane:-1,x:-ARENA.laneSpacing});
});

test('chosen screen targets stay locked and an empty landing cannot hit a different creature',() => {
  const {battle,events} = battleOf();
  battle.spawnWave();
  const [left,right,far] = battle.enemies;
  battle.enemies.forEach(enemy => {enemy.readyAt=enemy.staggerUntil=Infinity;});
  assert.notEqual(battle.target,right);
  assert.equal(battle.act('pulse','right',true,{target:right,point:{x:.81,y:.62}}),true);
  step(battle,.65);
  assert.ok(right.hp<right.maxHp);
  assert.equal(left.hp,left.maxHp);
  assert.equal(far.hp,far.maxHp);
  assert.equal(battle.act('lance','left',true,{target:null,point:{x:.1,y:.1}}),true);
  step(battle,.7);
  assert.ok(events.some(event=>event.type==='miss' && event.action.kind==='lance'));
  assert.equal(left.hp,left.maxHp);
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

test('close assist, aimed targets and HUD attacks use visible enemies in weapon reach',()=>{
  const make=(enemy,x,centerRange,surfaceRange)=>({enemy,centerRange,surfaceRange,depth:centerRange+4,
    bounds:{left:x-.06,right:x+.06,top:.42,bottom:.66},contact:null});
  const frost=make('frost',.55,3.2,2.6),another=make('other',.76,8,6.8);
  const empty={x:.31,y:.42},options={forgiving:true,closeReach:4.8,reach:20};
  const pick=(point,list,opts={})=>resolveAttackTarget(point,list,.012,{...options,...opts}).match;
  assert.equal(pick(empty,[frost,another]),frost);
  assert.equal(pick({x:.77,y:.51},[frost,another]),another);
  assert.equal(pick({x:.77,y:.51},[frost,another],{melee:true,reach:3.9}),frost);
  assert.equal(pick(empty,[another]),null);
  assert.equal(pick(empty,[another],{controls:true}),another);
  assert.equal(pick(empty,[frost,another],{controls:true,preferred:'other'}),another);
  assert.equal(pick(empty,[frost,another],{controls:true,preferred:'other',melee:true,reach:3.9}),frost);
  assert.equal(pick(empty,[another],{controls:true,melee:true,reach:3.9}),null);
  assert.equal(pick(empty,[frost],{forgiving:false,controls:true}),null);
  assert.equal(pick(empty,[],{controls:true,preferred:'frost'}),null);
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
  assert.equal(battle.enemies[2].hp,battle.enemies[2].maxHp);
});

test('touching the near surface counts at melee reach, and a detected strike lands immediately',()=>{
  const {battle}=battleOf();
  const target=battle.target;
  target.distance=4.35;
  target.readyAt=target.staggerUntil=Infinity;
  assert.ok(battle.rangeTo(target)>MOVES.punch.reach);
  assert.equal(battle.act('punch','left',true,{target,contact:{x:0,y:1.2,z:.64}}),true);
  battle.update(.04);
  assert.equal(target.hp,target.maxHp-MOVES.punch.damage);
});

test('a tutorial target allows real attacks without interfering with the battle or progression',()=>{
  const {battle,events}=battleOf();
  battle.start({training:true});
  battle.setTrainingDistance(3.2);
  const target=battle.target;
  assert.equal(battle.act('punch'),true);
  step(battle,3);
  assert.ok(events.some(event=>event.type==='hit'&&event.action.kind==='punch'));
  assert.equal(target.hp,target.maxHp);
  assert.equal(battle.stats.hits,0);
  assert.equal(battle.progression.drops.length,0);
  assert.equal(battle.hp,100);
  assert.equal(battle.wave,1);
  battle.start();
  assert.equal(battle.training,false);
  assert.ok(battle.rangeTo(battle.target)>MOVES.punch.reach);
});

test('early pack arrives in groups and a close Burst Seal damages the cluster',()=>{
  const {battle}=battleOf();
  battle.spawnWave();
  const [first,second,third]=battle.enemies;
  assert.ok(second.arrivalAt>first.arrivalAt+1);
  assert.ok(third.arrivalAt>second.arrivalAt+1);
  const originalDistance=second.distance;
  step(battle,1);
  assert.equal(second.distance,originalDistance);
  [first,second,third].forEach((enemy,index)=>{
    enemy.distance=index===2?10:2.5;
    enemy.x=index===1?1:0;
    enemy.readyAt=enemy.staggerUntil=Infinity;
  });
  assert.equal(battle.act('burst','right',true,{target:first}),true);
  step(battle,.7);
  assert.equal(first.hp,0);
  assert.equal(second.hp,0);
  assert.equal(third.hp,third.maxHp);
});

test('standard waves two and three allow missed attacks and slow counterplay',()=>{
  const battle=new BattleEngine(()=>{}, {random:()=>.9});
  battle.start();
  battle.spawnWave();
  battle.setLane(-1);
  battle.hp=66;
  let next=.6, count=0;
  for (let tick=0;tick<1800 && battle.status==='playing' && battle.wave<4;tick++) {
    if (battle.progression.draft) battle.progression.choose(0);
    const target=battle.target;
    if (target && battle.active && !battle.action && battle.time>=next) {
      const kind=battle.rangeTo(target)>4.25?'pulse':count%4===0?'burst':count%3===0?'kick':'punch';
      const aimed=count++%4===2?null:target;
      const acted=battle.act(kind,'right',false,{target:aimed});
      next=battle.time+(acted?.94:.30);
    }
    battle.update(.04);
  }
  assert.equal(battle.wave,4);
  assert.ok(battle.hp>=30);
  assert.equal(battle.stats.kills,6);
});

test('mundane threats dodge, surge needs guard, and open menus freeze combat time',() => {
  const {battle} = battleOf();
  const enemy = battle.target;
  const before = battle.hp;
  assert.equal(battle.dodge(-1),true);
  battle.resolveAttack(enemy,{kind:'shot',aim:0,lane:0});
  assert.equal(battle.hp,before);
  assert.equal(battle.stats.dodged,1);
  battle.setDefense(true);
  battle.resolveAttack(enemy,{kind:'surge',aim:0,lane:0});
  assert.equal(battle.stats.blocked,1);
  assert.equal(battle.hp,before);
  battle.paused = true;
  step(battle,8);
  assert.equal(battle.time,0);
  assert.equal(battle.act('pulse'),false);
});

test('a close pack leaves space and getting hit leaves time to counter',()=>{
  const {battle,events}=battleOf();
  battle.spawnWave();
  const enemy=battle.enemies[0];
  enemy.distance=ARENA.clearance+.1;
  enemy.x=0;
  enemy.attack={kind:'lunge',phase:'travel',age:0,travel:.28,aim:0,lane:0};
  step(battle,.34);
  assert.equal(enemy.distance,ARENA.clearance);
  assert.ok(battle.hp<100);
  const afterHit=battle.hp;
  assert.ok(battle.threatReadyAt>=battle.hurtUntil);
  battle.resolveAttack(battle.enemies[1],{kind:'shot',aim:0,lane:0});
  assert.equal(battle.hp,afterHit);
  assert.equal(events.at(-1).outcome,'protected');
  assert.equal(battle.act('burst','right',true,{target:enemy}),true);
  step(battle,.7);
  assert.equal(enemy.hp,0);
  assert.equal(battle.hp,afterHit);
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
  let meleeCount = 0;
  while (battle.status==='playing' && battle.time < 230) {
    if (battle.progression.draft) battle.progression.choose(0);
    const threat = battle.enemies.find(enemy => enemy.attack)?.attack;
    if (threat?.kind==='surge') {
      battle.setDefense(true);
    } else if (threat) {
      battle.setDefense(false);
      if (threat.phase==='travel' && threat.age>=threat.travel*.35) battle.dodge(1);
    } else {
      battle.setDefense(false);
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
