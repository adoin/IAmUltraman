import {CHARGE_COST,Progression,WARD_INTERVAL,FIRE,RANK_GAIN,critMultiplierAt} from './progression.js';

export const CREATURES = {
  'cinder-walker':{hp:126,speed:1.55,reach:3.1,height:3.4,color:0xff9854,attacks:['cinderLob','heavy','shot']},
  'glass-skitter':{hp:44,speed:2.9,reach:2.5,height:1.22,color:0x72dffd,attacks:['glassDash','lunge']},
  'frost-skipper':{hp:63,speed:2.5,reach:2.65,height:1.36,color:0xacecf4,attacks:['frostFan','lunge','shot']},
  'reed-stalker':{hp:102,speed:2.1,reach:3.3,height:3.7,color:0xc4f875,attacks:['thornBolt','lunge','shot']},
  'rust-mantis':{hp:88,speed:2.75,reach:3.2,height:2.9,color:0xff805b,attacks:['scythe','lunge','heavy']},
  'hollow-regent':{hp:475,speed:1.58,reach:3.4,height:4.65,color:0xeb8ac9,attacks:['mirrorClamp','surge','prismFork'],frenzy:['prismFork','mirrorClamp','surge','mirrorClamp']},
  'granite-sovereign':{hp:590,speed:1.64,reach:3.65,height:4.85,color:0xffc36e,attacks:['faultLine','boulderDrop','heavy','surge'],frenzy:['boulderDrop','faultLine','surge','faultLine']},
};

export const WAVES = [
  [['cinder-walker',0,8]],
  [['glass-skitter',-2,8],['glass-skitter',2,10],['frost-skipper',0,12]],
  [['reed-stalker',0,11],['glass-skitter',-3,8],['rust-mantis',3,9]],
  [['cinder-walker',-2,9],['rust-mantis',2,12],['frost-skipper',0,8]],
  [['hollow-regent',0,13],['glass-skitter',-3,9],['frost-skipper',3,10]],
  [['granite-sovereign',0,14],['rust-mantis',-3,9],['frost-skipper',3,10]],
];

export const PALM_MOVES=['lift','push','gather','starfall'];
export const MOVES = {
  candyFist:{gravity:true,basic:true,damage:20,release:.19,impact:.37,end:.45,reach:20,color:0xffa9ce},
  candyHeel:{gravity:true,basic:true,damage:30,release:.25,impact:.49,end:.58,reach:20,color:0xf3b6ff},
  lift:{gravity:true,damage:32,impact:.18,end:.42,cooldown:.83,reach:Infinity,color:0xffb3dd},
  push:{gravity:true,damage:36,impact:.19,end:.44,cooldown:.85,reach:Infinity,color:0xd6b1ff},
  gather:{gravity:true,damage:26,impact:.26,end:.55,cooldown:1.45,reach:Infinity,color:0xff86bd},
  starfall:{gravity:true,damage:50,impact:.42,end:.70,cooldown:1.2,reach:Infinity,color:0xffdd89},
  punch:{damage:24,reach:3.9,impact:.15,end:.34,stagger:.28},
  kick:{damage:37,reach:4.8,impact:.25,end:.62,stagger:.65},
  pulse:{damage:46,impact:.43,release:.11,end:.58,reach:20,color:0x7fffd4},
  lance:{damage:76,impact:.49,release:.12,end:.67,reach:27,color:0x99b8ff},
  burst:{damage:50,impact:.62,release:.13,end:.8,reach:22,radius:3.8,color:0xffa86a},
  chain:{damage:38,impact:.49,release:.13,end:.67,reach:24,radius:5.2,color:0xe3a1ff},
  fistBlade:{sword:true,basic:true,damage:21,release:.085,impact:.30,end:.42,reach:18,stagger:.18,color:0x9af5e5},
  heelBlade:{sword:true,basic:true,damage:29,release:.15,impact:.40,end:.55,reach:18,stagger:.30,color:0xc1eaff},
  sweep:{sword:true,damage:38,impact:.18,end:.45,cooldown:.78,reach:Infinity,stagger:.48,color:0xb5f5ef},
  cleave:{sword:true,damage:58,impact:.28,end:.58,cooldown:1.65,reach:Infinity,radius:3,stagger:1.45,color:0xd9faff},
  counter:{sword:true,damage:0,impact:0,end:.28,cooldown:2.3,reach:Infinity,color:0xa9eee2},
  rain:{sword:true,damage:7,impact:.3,end:.85,cooldown:5,reach:Infinity,stagger:.20,color:0xffdb80},
};
export const SWORD_MOVES = ['sweep','cleave','counter','rain'];
export function heroMove(hero,kind) {
  if(hero==='sweetheart')return kind==='punch'?'candyFist':kind==='kick'?'candyHeel':kind;
  if(hero!=='saint')return kind;
  return kind==='punch'?'fistBlade':kind==='kick'?'heelBlade':kind;
}

export const ATTACKS = {
  lunge:{windup:.49,travel:.28,damage:12,width:.92,form:'rush'},
  heavy:{windup:.64,travel:.27,damage:19,width:1.15,form:'smash'},
  shot:{windup:.60,travel:.48,damage:14,width:.76,reach:12,form:'bolt'},
  surge:{windup:.84,travel:.42,damage:24,width:Infinity,reach:15,form:'wave'},
  cinderLob:{windup:.70,travel:.48,damage:17,width:1.10,reach:15,form:'lob'},
  glassDash:{windup:.64,travel:.38,damage:15,width:.77,reach:10,form:'rush'},
  frostFan:{windup:.68,travel:.42,damage:16,width:.62,reach:15,form:'fan'},
  thornBolt:{windup:.57,travel:.38,damage:17,width:.66,reach:16,form:'bolt'},
  scythe:{windup:.62,travel:.35,damage:20,width:1.28,reach:7,form:'slash'},
  mirrorClamp:{windup:.79,travel:.44,damage:24,width:1.12,reach:18,form:'pincer'},
  prismFork:{windup:.84,travel:.33,damage:26,width:.83,reach:18,form:'beam'},
  faultLine:{windup:.76,travel:.49,damage:25,width:1.04,reach:18,form:'fault'},
  boulderDrop:{windup:.84,travel:.45,damage:29,width:1.46,reach:18,form:'fall'},
};
const EARLY_WAVES = {
  2:{spacing:1.85,health:.76,speed:.78,windup:1.28,damage:.7,recovery:.92},
  3:{spacing:1.25,health:.90,speed:.86,windup:1.16,damage:.84,recovery:.68},
};
export const ARENA = {halfWidth:5.3,laneSpacing:2.55,clearance:2.65,eyeOrigin:1.6};
export const DODGE = {duration:.52,cooldown:1.08,offset:.72};

const clamp = (n,min,max) => Math.min(max,Math.max(min,n));
const melee = kind => kind === 'punch' || kind === 'kick';

export class BattleEngine {
  constructor(onEvent = () => {},{endless=true,random=Math.random}={}) {
    this.onEvent = onEvent;
    this.endless = endless;
    this.random = random;
    this.difficulty = 'forgiving';
    this.practice = false;
    this.hero = 'warden';
    this.reset();
  }

  reset() {
    this.training = false;
    this.progression = new Progression(this.onEvent,this.random,this.hero);
    this.time = 0;
    this.wave = 0;
    this.hp = 100;
    this.player = {lane:0,x:0};
    this.destinationX=0;
    this.lateralSpeed=0;
    this.stride=0;
    this.dodgeDirection = 0;
    this.dodgeStartedAt = -DODGE.duration;
    this.dodgeReadyAt = 0;
    this.hurtUntil = 0;
    this.guard = false;
    this.guardHeld = false;
    this.guardQueued = false;
    this.guardReadyAt = 0;
    this.action = null;
    this.intent = 0;
    this.cores = 0;
    this.basicCritMisses=0;
    this.counterUntil = 0;
    this.enemies = [];
    this.cooldowns = {};
    this.breakUntil = null;
    this.threatReadyAt = 0;
    this.lastEnemyImpact = -Infinity;
    this.status = 'ready';
    this.paused = false;
    this.stats = {kills:0,hits:0,blocked:0,dodged:0};
  }

  start({training=false,x=0,destinationX=x}={}) {
    this.reset();
    this.player.x=clamp(x,-ARENA.halfWidth,ARENA.halfWidth);
    this.destinationX=clamp(destinationX,-ARENA.halfWidth,ARENA.halfWidth);
    this.training = training;
    this.status = 'playing';
    this.spawnWave();
  }

  setTrainingDistance(distance) {
    const target = this.enemies[0];
    if (!this.training || !target) return;
    target.x = this.player.x;
    target.distance = distance;
    this.action = null;
    this.cooldowns = {};
    this.guardReadyAt = this.time;
    this.dodgeDirection = 0;
    this.dodgeReadyAt = this.time;
    if(this.progression.capacitor)this.progression.capacitor.stored=this.progression.maxCharge;
    this.counterUntil = 0;
  }

  spawnWave() {
    const cycle = this.endless ? Math.floor(this.wave/WAVES.length) : 0;
    const composition = WAVES[this.endless ? this.wave%WAVES.length : this.wave];
    if (!composition) {
      this.finish('cleared');
      return;
    }
    this.wave++;
    const pacing = this.earlyPacing;
    this.breakUntil = null;
    this.threatReadyAt = this.time + .9;
    this.enemies = composition.map(([kind,lane,offset],index) => {
      const maxHp = Math.round(CREATURES[kind].hp*(1+cycle*.16)*(pacing?.health??1));
      const arrivalAt = this.time+index*(pacing?.spacing??0);
      return {id:`${this.wave}-${index}`,kind,lane,
        x:clamp(this.player.x+lane,-ARENA.halfWidth,ARENA.halfWidth),
        distance:offset,hp:maxHp,maxHp,burn:null,
        attack:null,pattern:0,enraged:false,pressure:0,retaliate:false,arrivalAt,readyAt:arrivalAt+.8+index*.7,staggerUntil:0,deadAt:null};
    });
    this.onEvent({type:'wave',wave:this.wave});
  }

  finish(status) {
    this.status = status;
    this.guard = this.guardHeld = false;
    this.onEvent({type:status});
  }

  get active() {
    return this.status === 'playing' && !this.paused && !this.progression.draft;
  }

  get earlyPacing() { return this.difficulty==='forgiving' ? EARLY_WAVES[this.wave] : null; }

  get target() {
    return this.enemies.filter(enemy => enemy.hp > 0).sort((a,b) =>
      this.rangeTo(a)-this.rangeTo(b))[0];
  }

  get dodging() { return this.dodgeDirection!==0 && this.time<this.dodgeStartedAt+DODGE.duration; }
  get dodgeOffset() {
    return this.dodging ? this.dodgeDirection*DODGE.offset*
      Math.sin(Math.PI*(this.time-this.dodgeStartedAt)/DODGE.duration) : 0;
  }
  get eyeX() { return clamp(this.player.x+this.dodgeOffset,-ARENA.halfWidth,ARENA.halfWidth); }
  rangeTo(enemy) { return Math.hypot(enemy.x-this.player.x,enemy.distance); }
  rangeToContact(enemy,contact) {
    return Math.hypot(enemy.x+contact.x-this.player.x,enemy.distance-contact.z);
  }

  setLane(lane) {
    if (!this.active || this.training || this.dodging || ![-1,0,1].includes(lane)) return false;
    this.destinationX=lane*ARENA.laneSpacing;
    return true;
  }

  followCamera(horizontal) {
    if (!this.active) return;
    if (Number.isFinite(horizontal)) this.destinationX=clamp(horizontal,-1,1)*ARENA.halfWidth;
    else if (Math.abs(this.destinationX)>ARENA.halfWidth*.82) this.destinationX=Math.sign(this.destinationX)*ARENA.halfWidth;
    else this.destinationX=this.player.x;
  }

  movePlayer(dt) {
    const gap=this.destinationX-this.player.x;
    const step=this.dodging?0:Math.abs(gap)<.008?gap:
      clamp(gap*(1-Math.exp(-dt*13)),-5.6*dt,5.6*dt);
    this.player.x=clamp(this.player.x+step,-ARENA.halfWidth,ARENA.halfWidth);
    this.player.lane=Math.abs(this.player.x)<ARENA.laneSpacing*.5?0:Math.sign(this.player.x);
    this.lateralSpeed=step/dt;
    this.stride+=Math.abs(step)*3.7;
  }

  dodge(direction) {
    if (!this.active || this.time<this.dodgeReadyAt || (direction!==-1 && direction!==1)) return false;
    this.dodgeDirection = direction;
    this.dodgeStartedAt = this.time;
    this.dodgeReadyAt = this.time+DODGE.cooldown;
    this.onEvent({type:'dodge-start'});
    return true;
  }

  cooldown(kind) {
    return Math.max(0,(this.cooldowns[kind] ?? 0)-this.time);
  }

  setDefense(held) {
    if (!this.active || !this.progression.capacitor) return;
    if (held && !this.guardHeld && this.progression.capacitor.stored>=this.progression.blockCost && this.time>=this.guardReadyAt) {
      if (this.action) this.guardQueued = true;
      else this.guard = true;
    }
    if (!held) {
      this.guardQueued = false;
      this.dropGuard();
    }
    this.guardHeld = held;
  }

  dropGuard() {
    if (!this.guard) return;
    this.guard = false;
    this.guardReadyAt = this.time + .55;
  }

  act(kind,side = 'right',prepared = false,{target=this.target,point=null,contact=null,direction=0} = {}) {
    kind=heroMove(this.hero,kind);
    const move = MOVES[kind];
    if (!this.active || !move || Boolean(move.sword)!==(this.hero==='saint') || Boolean(move.gravity)!==(this.hero==='sweetheart') ||
        (this.action && kind!=='counter') || this.cooldown(kind) ||
        !this.enemies.some(enemy => enemy.hp>0)) return false;
    if (kind==='rain' && this.intent<1 || kind==='starfall' && this.cores<1) return false;
    if (move.sword && !target) target=this.target;
    if (target && (!this.enemies.includes(target) || target.hp<=0)) return false;
    const cost=CHARGE_COST[kind];
    if(cost){
      const capacitor=this.progression.capacitor;
      if(capacitor.stored<cost){
        this.onEvent({type:'charge-short'});
        return false;
      }
      capacitor.stored-=cost;
    }
    this.dropGuard();
    const windup = cost && !prepared ? .12 : 0;
    if(move.cooldown)this.cooldowns[kind] = this.time+move.cooldown/(1+(this.progression.ranks.tempo??0)*RANK_GAIN.tempo);
    const impact = prepared && melee(kind) ? .035 : move.impact;
    const action = {kind,side,target,point,contact,prepared,impact,age:0,windup,hit:false,released:false};
    if(kind==='push')action.direction=direction===-1||direction===1?direction:(target?.x>0?-1:1);
    if(kind==='starfall'){action.cores=this.cores;this.cores=0;}
    if (kind==='counter') {
      this.counterUntil=this.time+1;
      action.hit=true;
    }
    if (kind==='rain') {
      action.blades=this.intent*10;
      action.fallen=0;action.sent=0;action.volley=[];
      this.intent=0;
    }
    if (!this.action || kind!=='counter') this.action=action;
    this.onEvent({type:'action',action});
    return true;
  }

  hit(action) {
    const {kind,target,contact} = action;
    const move = MOVES[kind];
    const bursts=[];
    if (move.gravity && !move.basic) {
      this.hitGravity(action,bursts);
      for(const burst of bursts)this.detonate(burst);
      return;
    }
    if (kind==='sweep') {
      for (const enemy of this.enemies) if (enemy.hp>0) this.strike(action,enemy,move.damage,bursts);
      for (const burst of bursts) this.detonate(burst);
      return;
    }
    if (!target || target.hp <= 0 || !this.enemies.includes(target)) {
      this.onEvent({type:'miss',action});
      return;
    }
    const range = melee(kind) && contact ? this.rangeToContact(target,contact) : this.rangeTo(target);
    if (range>move.reach) {
      this.onEvent({type:'miss',action});
      return;
    }
    for (const enemy of this.enemies) {
      if (enemy.hp <= 0) continue;
      const primary = enemy === target;
      if (!primary && (!move.radius || this.rangeTo(enemy) > move.reach ||
        Math.hypot(enemy.x-target.x,enemy.distance-target.distance) > move.radius)) continue;
      this.strike(action,enemy,move.damage*(primary?1:.65),bursts);
    }
    for (const burst of bursts) this.detonate(burst);
  }

  hitGravity(action,bursts) {
    const {kind}=action;
    const target=action.target?.hp>0?action.target:this.target;
    if (!target)return;
    action.target=target;
    const {x,distance}=target;
    const live=this.enemies.filter(e=>e.hp>0);
    const ranks=this.progression.ranks;
    const radius=kind==='starfall'?3+action.cores*2:5.8+(ranks.sugarOrbit??0)*.8;
    const endX=clamp(x+(action.direction??0)*3.6,-ARENA.halfWidth,ARENA.halfWidth);
    const group=live.filter(e=>e===target || (kind==='push' ?
      Math.abs(e.distance-distance)<1.65 && (e.x-x)*action.direction>=0 && Math.abs(e.x-x)<=Math.abs(endX-x)+.6 :
      kind!=='lift' && Math.hypot(e.x-x,e.distance-distance)<=radius));
    if(kind!=='starfall')this.cores=Math.min(3,this.cores+1);
    for(const [i,enemy] of group.entries()){
      const boss=!!CREATURES[enemy.kind].frenzy;
      const resists=enemy.retaliate || enemy.attack?.braced;
      if(!resists)enemy.attack=null;
      if(kind==='lift' && !boss && !resists){
        const duration=1.45+(ranks.sugarOrbit??0)*.22;
        enemy.lift={at:this.time,end:this.time+duration};
        enemy.staggerUntil=this.time+duration;
      }
      if(kind==='starfall')enemy.lift=null;
      if(!resists && (kind==='push' || kind==='gather')){
        const offset=group.length>1?(i-(group.length-1)/2)*.55:0;
        const dest=kind==='push'?(enemy===target?endX:enemy.x+action.direction*1.2):x+offset;
        enemy.slide={at:this.time,x:enemy.x,z:enemy.distance,toX:clamp(dest,-ARENA.halfWidth,ARENA.halfWidth),
          toZ:kind==='gather'?distance+Math.abs(offset)*.3:enemy.distance};
      }
      enemy.staggerUntil=Math.max(enemy.staggerUntil,this.time+(boss?.42:.68));
      const mult=kind==='starfall'?(1+.63*action.cores):kind==='push'&&enemy!==target?.78:1;
      this.strike(action,enemy,MOVES[kind].damage*mult,bursts);
    }
  }

  strike(action,enemy,baseDamage,bursts) {
    const {kind}=action;
    const move=MOVES[kind];
    const impactAt={x:enemy.x,distance:enemy.distance};
    if (this.hero==='saint' && kind!=='rain') this.intent=Math.min(10,this.intent+1);
    if (this.training) {
      this.onEvent({type:'hit',action,enemy,damage:baseDamage,critical:false});
      return;
    }
    const ranks = this.progression.ranks;
    const basic=melee(kind)||move.basic;
    const critical = ranks.precision>0 && ((basic && this.basicCritMisses>=2) || this.random()<this.progression.critChance);
    if(basic && ranks.precision)this.basicCritMisses=critical?0:this.basicCritMisses+1;
    if(basic && ranks.fastCharge){
      const cap=this.progression.capacitor;
      cap.stored=Math.min(this.progression.maxCharge,cap.stored+ranks.fastCharge*RANK_GAIN.contactCharge);
    }
    if(basic && ranks.tempo){
      for(const skill of ['sweep','cleave','counter'])if(this.cooldown(skill)>0)
        this.cooldowns[skill]=Math.max(this.time,this.cooldowns[skill]-ranks.tempo*RANK_GAIN.contactRecovery);
    }
    const swordBonus=move.basic && move.sword?ranks.swordEdge*RANK_GAIN.edge:kind==='rain'?ranks.swordRain*RANK_GAIN.rain:0;
    const damage = Math.round(baseDamage*(1+ranks.force*(basic?RANK_GAIN.basicForce:RANK_GAIN.force))*(1+swordBonus)*
      (critical?critMultiplierAt(ranks.precision):1));
    enemy.hp = Math.max(0,enemy.hp-damage);
    enemy.staggerUntil = Math.max(enemy.staggerUntil,this.time + (move.stagger ?? .4));
    if (kind === 'kick' || kind==='sweep') {
      const length = this.rangeTo(enemy) || 1;
      const push=kind==='sweep'?2.8:1.15;
      enemy.x = clamp(enemy.x+(enemy.x-this.player.x)/length*push,-ARENA.halfWidth,ARENA.halfWidth);
      enemy.distance += enemy.distance/length*push;
    }
    const smallInterrupt = CREATURES[enemy.kind].height<1.7 && damage>=22;
    const canInterrupt=!enemy.attack?.braced;
    const forceBreak=!!(canInterrupt && basic && ranks.force && enemy.hp && enemy.attack?.phase==='windup');
    if (canInterrupt && enemy.attack && (kind==='cleave' || enemy.attack.phase==='windup' &&
        (smallInterrupt || (basic && ranks.force) || kind==='kick' || kind==='sweep' || kind==='lance' || !enemy.hp))) {
      enemy.attack = null;
      enemy.readyAt = this.time + .75;
      this.onEvent({type:'interrupt',enemy});
    }
    if(enemy.hp && !enemy.attack?.braced){
      // A multi-target spell or a hundred-blade volley counts once on each creature.
      action.pressured??=new Set();
      if(!action.pressured.has(enemy)){
        action.pressured.add(enemy);
        enemy.pressure=(enemy.pressure??0)+1;
        if(enemy.pressure>=(CREATURES[enemy.kind].frenzy?2:3))enemy.retaliate=true;
      }
    }
    this.stats.hits++;
    this.onEvent({type:'hit',action,enemy,damage,critical,impactAt,forceBreak});
    const erupt=ranks.ember && this.brand(action,enemy,ranks.ember,basic?2:1);
    if (!enemy.hp) this.kill(enemy);
    if(erupt){
      const burst={enemy,...impactAt,rank:ranks.ember};
      // Resolve the whole direct strike before its secondary explosions.
      if(bursts)bursts.push(burst);
      else this.detonate(burst);
    }
  }

  kill(enemy) {
    if(enemy.deadAt!==null)return;
    enemy.deadAt = this.time;
    enemy.attack = enemy.burn = null;
    this.stats.kills++;
    this.onEvent({type:'kill',enemy});
    this.progression.kill(enemy,this.time);
  }

  fireDamage(enemy,amount,source) {
    const damage=Math.min(enemy.hp,amount);
    if(damage<=0)return;
    enemy.hp-=damage;
    this.onEvent({type:'fire-damage',enemy,damage,source});
  }

  brand(action,enemy,rank,marks) {
    const prior=enemy.burn?.until>=this.time?enemy.burn:null;
    if(action.kind==='rain'){
      // A volley brands each target once. Later blades can still finish a burning foe.
      action.branded??=new Set();
      if(action.branded.has(enemy))return !enemy.hp && !!prior;
      action.branded.add(enemy);
    }
    if(!prior && enemy.hp)this.fireDamage(enemy,FIRE.ignite*rank,'ignite');
    const stacks=(prior?.stacks??0)+marks;
    if(!enemy.hp || stacks>=3){enemy.burn=null;return true;}
    enemy.burn={stacks,rank,at:prior?.at??this.time+FIRE.firstTick,until:this.time+FIRE.duration};
    return false;
  }

  detonate(burst) {
    const {enemy:origin,x,distance,rank}=burst;
    this.onEvent({type:'fire-burst',enemy:origin,x,distance});
    for(const enemy of this.enemies){
      const gap=Math.hypot(enemy.x-x,enemy.distance-distance);
      if(!enemy.hp || (enemy!==origin && gap>FIRE.radius))continue;
      const falloff=enemy===origin?1:.75*(1-.65*gap/FIRE.radius);
      this.fireDamage(enemy,Math.round(FIRE.blast*rank*falloff),'blast');
      if(!enemy.hp)this.kill(enemy);
      else if(enemy!==origin){
        const prior=enemy.burn?.until>=this.time?enemy.burn:null;
        enemy.burn={rank:Math.max(rank,prior?.rank??0),stacks:prior?.stacks??1,
          at:prior?.at??this.time+FIRE.firstTick,until:this.time+FIRE.duration};
      }
    }
  }

  updateBurn(enemy) {
    const burn = enemy.burn;
    if (!burn) return;
    const due=Math.floor((Math.min(this.time,burn.until)-burn.at+1e-9)/FIRE.interval)+1;
    if(due>0){
      burn.at+=due*FIRE.interval;
      this.fireDamage(enemy,due*FIRE.tick*burn.rank*burn.stacks,'tick');
      if(!enemy.hp){
        this.kill(enemy);
        this.detonate({enemy,x:enemy.x,distance:enemy.distance,rank:burn.rank});
        return;
      }
    }
    if(this.time>=burn.until)enemy.burn=null;
  }

  update(dt) {
    if (this.status!=='playing' || this.paused || !(dt>0)) return;
    const progress = this.progression;
    if (progress.draft) {
      progress.tickDraft(dt);
      return;
    }
    this.time += dt;
    this.movePlayer(dt);
    for(const enemy of this.enemies){
      if(!enemy.slide)continue;
      const slide=enemy.slide, t=Math.min(1,(this.time-slide.at)/.31), ease=1-(1-t)**3;
      enemy.x=slide.x+(slide.toX-slide.x)*ease;
      enemy.distance=slide.z+(slide.toZ-slide.z)*ease;
      if(t===1)enemy.slide=null;
    }
    if(this.training && this.enemies[0])this.enemies[0].x=this.player.x;
    if(progress.capacitor) progress.capacitor.stored=Math.min(progress.maxCharge,progress.capacitor.stored+progress.chargeRate*dt);
    if(this.guardHeld && !this.action && progress.capacitor?.stored>=progress.blockCost && this.time>=this.guardReadyAt)this.guard=true;

    if (this.action) {
      const action = this.action;
      const move = MOVES[action.kind];
      action.age += dt;
      if (move.release && !action.released && action.age >= action.windup+move.release) {
        action.released = true;
        this.onEvent({type:'launch',action});
      }
      if (action.kind==='rain') {
        const weakest=()=>this.enemies.reduce((best,e)=>e.hp>0 && (!best || e.hp<best.hp)?e:best,null);
        const send=Math.min(action.blades,Math.max(0,1+Math.floor((action.age-.09)/.024)));
        while (action.sent<send) {
          const blade={target:weakest()??action.target,index:action.sent++};
          action.volley.push(blade);
          this.onEvent({type:'blade-fall',action,blade});
        }
        const due=Math.min(action.blades,Math.max(0,1+Math.floor((action.age-.34)/.024)));
        while (action.fallen<due) {
          const target=weakest();
          const blade=action.volley[action.fallen++];
          if (target) action.target=target;
          blade.target=action.target;
          if (target) this.strike(action,target,move.damage);
        }
      } else if (!action.hit && action.age >= action.windup+action.impact) {
        action.hit = true;
        this.hit(action);
      }
      if (action.age >= action.windup+move.end+(action.blades??0)*.024) {
        this.action = null;
        if (this.guardQueued && this.guardHeld && progress.capacitor?.stored>=progress.blockCost && this.time>=this.guardReadyAt) this.guard=true;
        this.guardQueued = false;
      }
    }

    if (this.training) return;
    for (const enemy of this.enemies) if (enemy.hp>0) this.updateBurn(enemy);
    const alive = this.enemies.filter(enemy => enemy.hp>0);
    if (alive.length && this.time>=progress.wardAt) {
      progress.wardAt = this.time+WARD_INTERVAL;
      progress.drop('ward',this.time,this.player.x,3);
    }
    for (const enemy of alive) {
      this.updateEnemy(enemy,dt,alive.length>1);
      if (this.status !== 'playing') return;
    }
    progress.collect(this.time,amount=>{this.hp=Math.min(100,this.hp+amount);});
    if (progress.draft) return;

    if (this.breakUntil !== null) {
      if (this.time >= this.breakUntil) this.spawnWave();
    } else if (!this.target && this.action?.kind!=='rain') {
      const recoveryFloor = this.difficulty==='forgiving' ? ({1:80,2:60}[this.wave]??0) : 0;
      this.hp = Math.max(recoveryFloor,Math.min(100,this.hp+14));
      if(progress.capacitor)progress.capacitor.stored=Math.min(progress.maxCharge,progress.capacitor.stored+1);
      this.breakUntil = this.time + 1.25;
      this.onEvent({type:'wave-clear',wave:this.wave});
    }
  }

  updateEnemy(enemy,dt,formation) {
    if (enemy.hp<=0) return;
    const type = CREATURES[enemy.kind];
    if(type.frenzy && !enemy.enraged && enemy.hp<=enemy.maxHp*.5){
      enemy.enraged=true;enemy.pattern=0;
      this.onEvent({type:'boss-phase',enemy});
    }
    const attack = enemy.attack;
    if (attack) {
      attack.age += dt;
      if (attack.phase === 'windup' && attack.age >= attack.windup) {
        attack.phase = 'travel';
        attack.age -= attack.windup;
        this.onEvent({type:'enemy-launch',enemy,attack});
      }
      if (attack.phase === 'travel') {
        if(attack.kind==='glassDash' || attack.kind==='scythe'){
          const t=clamp(attack.age/attack.travel,0,1);
          const curve=attack.kind==='glassDash'?Math.sin(t*Math.PI)*attack.flank*.78:0;
          enemy.x=clamp(attack.fromX+(attack.aim-attack.fromX)*t+curve,-ARENA.halfWidth,ARENA.halfWidth);
          enemy.distance=attack.fromDepth+(ARENA.clearance-attack.fromDepth)*t;
        }
        if (attack.kind === 'lunge') enemy.distance = Math.max(ARENA.clearance,enemy.distance-dt*4.2);
        if (attack.age >= attack.travel) this.resolveAttack(enemy,attack);
      }
      return;
    }
    if (this.time<enemy.arrivalAt || this.time<(enemy.lift?.end??0) || (!enemy.retaliate && this.time<enemy.staggerUntil)) return;
    const pacing = this.earlyPacing;
    const gap = enemy.distance;
    const ranged=enemy.kind==='frost-skipper'||enemy.kind==='reed-stalker';
    const wave=Math.sin(this.time*(ranged?1.6:2.6)+enemy.pattern+enemy.lane);
    const weave=ranged?wave*.88:enemy.kind==='glass-skitter'&&gap>type.reach?wave*1.1:0;
    const lane = formation ? clamp(enemy.lane*.58,-1.85,1.85) : 0;
    const desiredX = clamp(this.player.x+lane+weave,-ARENA.halfWidth,ARENA.halfWidth);
    enemy.x += clamp(desiredX-enemy.x,-1.95*dt,1.95*dt);
    const lateralGap = enemy.x-this.player.x;
    const stopDepth = Math.max(ARENA.clearance,Math.sqrt(Math.max(0,(type.reach-.2)**2-lateralGap**2)));
    const rotation=enemy.enraged?type.frenzy:type.attacks;
    const planned=rotation[enemy.pattern%rotation.length];
    const next=enemy.retaliate && this.rangeTo(enemy)>(ATTACKS[planned].reach??type.reach)?rotation[0]:planned;
    const reach=ATTACKS[next].reach??Math.max(3.16,type.reach);
    if (this.time >= enemy.readyAt && this.time >= this.threatReadyAt && this.rangeTo(enemy) <= reach &&
        !this.enemies.some(other => other.attack)) {
      const spec = ATTACKS[next];
      enemy.pattern++;
      const speed=(this.difficulty==='intense'?.91:pacing?.windup??1)*(enemy.enraged?.87:1);
      const aim=this.player.x,flank=aim>1?-1:aim<-1?1:enemy.pattern%2?1:-1;
      const lanes=[aim];
      if(next==='frostFan'||next==='prismFork'){
        const offset=next==='frostFan'?2.05:2.55;
        for(const sign of (next==='frostFan'?[-1,1]:[flank])){
          const x=aim+offset*sign;
          if(Math.abs(x)<=ARENA.halfWidth)lanes.push(x);
        }
      }
      const windup=Math.max(spec.windup*speed,this.lastEnemyImpact+1.28-this.time-spec.travel);
      enemy.attack={kind:next,phase:'windup',age:0,windup,travel:spec.travel,
        aim,lanes,lane:this.player.lane,fromX:enemy.x,fromDepth:enemy.distance,flank,braced:enemy.retaliate};
      enemy.retaliate=false;enemy.pressure=0;
      this.threatReadyAt = this.time+Math.max(.49,(this.difficulty==='intense'?.67:.86)-this.wave*.045);
      this.onEvent({type:'telegraph',enemy,attack:enemy.attack});
    } else if(ranged && gap<4.4 && this.time<enemy.readyAt){
      enemy.distance=Math.min(4.4,gap+dt*type.speed*.78);
    } else if (gap > stopDepth) {
      enemy.distance = Math.max(stopDepth,enemy.distance-dt*type.speed*(this.difficulty==='intense' ? 1.17 : pacing?.speed??1));
    }
  }

  resolveAttack(enemy,attack) {
    const spec = ATTACKS[attack.kind];
    const pacing = this.earlyPacing;
    let outcome = 'damage';
    if (this.hero==='saint' && this.time<this.counterUntil) {
      outcome='reflected';
      this.stats.blocked++;
      this.strike({kind:'counter',target:enemy},enemy,spec.damage);
    } else if (this.dodging) {
      this.stats.dodged++;
      outcome = 'dodge';
    } else if (Number.isFinite(attack.aim) && (attack.lanes??[attack.aim]).every(x=>Math.abs(this.player.x-x)>=spec.width)) {
      outcome = 'lane-clear';
    } else if (this.time<this.hurtUntil) {
      outcome = 'protected';
    } else if (this.guard && this.progression.capacitor?.stored>=this.progression.blockCost) {
      this.stats.blocked++;
      this.progression.capacitor.stored-=this.progression.blockCost;
      if(this.progression.capacitor.stored<this.progression.blockCost)this.dropGuard();
      outcome = 'block';
      if(this.progression.ranks.aegis && enemy.hp && !this.training){
        const damage=Math.min(enemy.hp,this.progression.ranks.aegis*RANK_GAIN.retort);
        enemy.hp-=damage;
        this.onEvent({type:'shield-retort',enemy,damage});
        if(!enemy.hp){
          const burn=enemy.burn;
          this.kill(enemy);
          if(burn)this.detonate({enemy,x:enemy.x,distance:enemy.distance,rank:burn.rank});
        }
      }
    } else if (!this.practice && this.progression.barrier>0) {
      this.progression.barrier--;
      this.stats.blocked++;
      outcome = 'ward-block';
    } else if (!this.practice) {
      this.progression.wardAt = this.time+WARD_INTERVAL;
      const damageScale = this.difficulty==='intense' ? 1.2 : pacing?.damage??1;
      this.hp = Math.max(0,this.hp-Math.round(spec.damage*damageScale));
      this.hurtUntil = this.time+(this.difficulty==='intense'?.76:1.12);
    } else {
      outcome = 'practice';
    }
    enemy.attack = null;
    enemy.readyAt = this.time + (enemy.enraged?.40:this.difficulty==='intense'?.60:.84);
    const recovery = pacing?.recovery??(this.enemies.length>1 ? (this.difficulty==='intense'?.32:.62) : 0);
    this.threatReadyAt = Math.max(this.threatReadyAt,this.time+recovery,this.hurtUntil);
    this.lastEnemyImpact=this.time;
    this.onEvent({type:'defense',outcome,enemy,attack});
    if (!this.hp) this.finish('down');
  }
}

export const isMelee = melee;
