import test from 'node:test';
import assert from 'node:assert/strict';
import {ATTACKS,BattleEngine,CREATURES,DODGE} from '../src/combat.js';

function encounter(kind){
  const events=[],battle=new BattleEngine(e=>events.push(e),{random:()=>.9});
  battle.start();
  const enemy=battle.target;
  Object.assign(enemy,{kind,hp:CREATURES[kind].hp,maxHp:CREATURES[kind].hp,distance:7});
  return {battle,enemy,events};
}

test('every enemy skill deals damage, can be head-dodged and costs one cell when shielded',()=>{
  for(const kind of Object.keys(ATTACKS))for(const defense of ['open','dodge','shield']){
    const {battle,enemy,events}=encounter('granite-sovereign');
    if(defense==='dodge')battle.dodge(-1);
    if(defense==='shield')battle.setDefense(true);
    battle.resolveAttack(enemy,{kind,aim:0,lanes:[0]});
    assert.equal(events.at(-1).outcome,{open:'damage',dodge:'dodge',shield:'block'}[defense],kind);
    assert.equal(battle.hp,defense==='open'?100-ATTACKS[kind].damage:100);
    if(defense==='shield')assert.equal(battle.progression.capacitor.stored,2);
  }
});

test('both bosses telegraph from range, change rotation at half health and leave a dodge between hits',()=>{
  for(const kind of ['hollow-regent','granite-sovereign']){
    const {battle,enemy,events}=encounter(kind),impacts=[];
    battle.practice=true;enemy.distance=13;
    const tick=()=>{battle.update(.02);if(events.at(-1)?.type==='defense' && impacts.at(-1)!==battle.lastEnemyImpact)impacts.push(battle.lastEnemyImpact);};
    for(let i=0;i<100;i++){tick();if(enemy.attack)break;}
    assert.equal(enemy.attack.kind,CREATURES[kind].attacks[0]);
    const locked=enemy.attack.aim;battle.setLane(1);
    while(!impacts.length && battle.time<8)tick();
    assert.equal(locked,0);
    assert.equal(events.filter(e=>e.type==='defense')[0].outcome,'lane-clear');
    enemy.hp=Math.floor(enemy.maxHp*.48);
    for(let i=0;i<550;i++)tick();
    assert.ok(enemy.enraged);
    const phase=events.findIndex(e=>e.type==='boss-phase');
    assert.deepEqual(events.slice(phase).filter(e=>e.type==='telegraph').slice(0,2).map(e=>e.attack.kind),CREATURES[kind].frenzy.slice(0,2));
    assert.ok(impacts.length>=4);
    assert.ok(impacts.slice(1).every((t,i)=>t-impacts[i]>DODGE.cooldown+.10));
  }
});

test('repeated hits provoke a warned counterattack without preventing damage',()=>{
  const {battle,enemy,events}=encounter('hollow-regent');battle.hero='sweetheart';
  enemy.distance=8;battle.time=1;
  for(const kind of ['lift','gather'])battle.strike({kind},enemy,5,[]);
  assert.ok(enemy.retaliate);
  battle.update(.02);
  const cast=enemy.attack;assert.ok(cast?.braced);assert.equal(events.at(-1).type,'telegraph');
  battle.hitGravity({kind:'lift',target:enemy},[]);
  assert.equal(enemy.attack,cast);assert.ok(enemy.hp<enemy.maxHp-10);
});

test('walking into the second marked prism lane is a hit and the gap is safe',()=>{
  const {battle,enemy,events}=encounter('hollow-regent');
  for(const [x,outcome] of [[2.55,'damage'],[1.26,'lane-clear']]){
    battle.player.x=x;battle.resolveAttack(enemy,{kind:'prismFork',aim:0,lanes:[0,2.55]});
    assert.equal(events.at(-1).outcome,outcome);
  }
});
