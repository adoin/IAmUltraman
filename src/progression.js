const common=['ember','precision','force'];
export const UPGRADES = {
  sweetheart:[...common,'sugarOrbit'],
  warden:[...common,'fastCharge','extraCell','aegis'],
  saint:[...common,'swordEdge','swordRain','tempo'],
};
export const DRAFT_TIME = 10;
export const WARD_INTERVAL = 12;
export const DROP_TIME = .78;
export const DROP_COLORS = {experience:0xc68bff,ward:0x78ead8,coil:0xffbc62,cell:0xffe29c,repair:0xfcb08c};
export const CHARGE_COST = {pulse:1,lance:2,burst:2,chain:1};
export const FIRE={ignite:6,tick:4,blast:24,radius:3.8,firstTick:.25,interval:.5,duration:3};
export const critChanceAt=rank=>1-.76**rank;
export const critMultiplierAt=rank=>2+.12*(rank-1);
export const RANK_GAIN={force:.18,basicForce:.40,edge:.35,rain:.25,chargeRate:.32,contactCharge:.25,
  tempo:.20,contactRecovery:.30,retort:16};
export function upgradeValues(key,rank) {
  const scaled=n=>Number((n*rank).toFixed(2));
  switch(key){
    case 'sugarOrbit':return {radius:scaled(.8),seconds:scaled(.22)};
    case 'ember':return {blast:scaled(FIRE.blast),tick:scaled(FIRE.tick)};
    case 'precision':return {chance:Number((100*critChanceAt(rank)).toFixed(1)),mult:Number(critMultiplierAt(rank).toFixed(2))};
    case 'force':return {basic:scaled(100*RANK_GAIN.basicForce),other:scaled(100*RANK_GAIN.force)};
    case 'fastCharge':return {rate:scaled(RANK_GAIN.chargeRate),refund:scaled(RANK_GAIN.contactCharge)};
    case 'swordEdge':return {damage:scaled(100*RANK_GAIN.edge)};
    case 'swordRain':return {damage:scaled(100*RANK_GAIN.rain)};
    case 'tempo':return {rate:scaled(100*RANK_GAIN.tempo),seconds:scaled(RANK_GAIN.contactRecovery)};
    case 'aegis':return {cost:Number((1/(1+.25*rank)).toFixed(2)),damage:scaled(RANK_GAIN.retort)};
    default:return {};
  }
}

export class Progression {
  constructor(emit,random,hero='warden') {
    this.emit = emit;
    this.random = random;
    this.level = 1;
    this.experience = 0;
    this.hero=hero;
    this.ranks = Object.fromEntries(UPGRADES[hero].map(key=>[key,0]));
    this.draft = null;
    this.drops = [];
    this.capacitor=hero==='warden'?{stored:3,bonusRate:0}:null;
    this.barrier = 0;
    this.wardAt = WARD_INTERVAL;
  }

  get goal() { return 22+(this.level-1)*14; }
  get maxCharge() { return this.capacitor?3+this.ranks.extraCell:0; }
  get chargeRate() { return this.capacitor ? .8+this.ranks.fastCharge*RANK_GAIN.chargeRate+this.capacitor.bonusRate : 0; }
  get blockCost() { return 1/(1+(this.ranks.aegis??0)*.25); }
  get critChance() { return critChanceAt(this.ranks.precision); }

  gainExperience(amount) {
    this.experience += amount;
    if (this.draft || this.experience<this.goal) return;
    this.experience -= this.goal;
    this.level++;
    const pool = [...UPGRADES[this.hero]];
    const options = Array.from({length:3},()=>pool.splice(Math.floor(this.random()*pool.length),1)[0]);
    this.draft = {id:this.level,options,remaining:DRAFT_TIME};
    this.emit({type:'upgrade-open'});
  }

  choose(index,source='manual') {
    const key = this.draft?.options[index];
    if (!key) return false;
    this.ranks[key]++;
    if (key==='extraCell') this.capacitor.stored = Math.min(this.maxCharge,this.capacitor.stored+1);
    this.draft = null;
    this.emit({type:'upgrade',key,rank:this.ranks[key],source});
    return true;
  }

  tickDraft(dt) {
    this.draft.remaining = Math.max(0,this.draft.remaining-dt);
    if (this.draft.remaining===0) this.choose(Math.floor(this.random()*3),'timeout');
  }

  drop(kind,time,x,depth,value=1) {
    const item = {kind,x,depth,value,life:DROP_TIME,readyAt:time+DROP_TIME};
    this.drops.push(item);
    this.emit({type:'drop',item});
  }

  kill(enemy,time) {
    this.drop('experience',time,enemy.x,enemy.distance,10+Math.ceil(enemy.maxHp/9));
    const choice = this.random();
    if (choice<.36) {
      const kind=this.capacitor?(choice<.12?'coil':choice<.24?'cell':'repair'):(choice<.12?'ward':'repair');
      this.drop(kind,time,enemy.x+.35,enemy.distance);
    }
  }

  collect(time,heal) {
    if (this.draft) return;
    if (this.experience>=this.goal) this.gainExperience(0);
    while (!this.draft && this.drops[0]?.readyAt<=time) {
      const item = this.drops.shift();
      if (item.kind==='ward') this.barrier++;
      if (item.kind==='coil' && this.capacitor) this.capacitor.bonusRate += .08;
      if (item.kind==='cell' && this.capacitor) this.capacitor.stored = Math.min(this.maxCharge,this.capacitor.stored+1);
      if (item.kind==='repair') heal(16);
      this.emit({type:'pickup',item});
      if (item.kind==='experience') this.gainExperience(item.value);
    }
  }
}
