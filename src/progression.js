export const UPGRADES = ['ember','precision','flow','reservoir','force','tempo','aegis'];
export const DRAFT_TIME = 10;
export const WARD_INTERVAL = 12;
export const DROP_TIME = .78;
export const DROP_COLORS = {experience:0xc68bff,ward:0x78ead8,flow:0x73aaff,mana:0x55dcff,repair:0xfcb08c};
export const MANA_COST = {pulse:12,lance:24,burst:21,chain:18,cleave:10,counter:6};

export class Progression {
  constructor(emit,random) {
    this.emit = emit;
    this.random = random;
    this.level = 1;
    this.experience = 0;
    this.ranks = Object.fromEntries(UPGRADES.map(key=>[key,0]));
    this.draft = null;
    this.drops = [];
    this.mana = this.maxMana;
    this.regenBonus = 0;
    this.barrier = 0;
    this.wardAt = WARD_INTERVAL;
  }

  get goal() { return 22+(this.level-1)*14; }
  get maxMana() { return 100+this.ranks.reservoir*18; }
  get regen() { return 9+this.ranks.flow*1.8+this.regenBonus; }
  get maxShield() { return 100+this.ranks.aegis*12; }
  get critChance() { return 1-.87**this.ranks.precision; }

  gainExperience(amount) {
    this.experience += amount;
    if (this.draft || this.experience<this.goal) return;
    this.experience -= this.goal;
    this.level++;
    const pool = [...UPGRADES];
    const options = Array.from({length:3},()=>pool.splice(Math.floor(this.random()*pool.length),1)[0]);
    this.draft = {id:this.level,options,remaining:DRAFT_TIME};
    this.emit({type:'upgrade-open'});
  }

  choose(index,source='manual') {
    const key = this.draft?.options[index];
    if (!key) return false;
    this.ranks[key]++;
    if (key==='reservoir') this.mana = Math.min(this.maxMana,this.mana+18);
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
    if (choice<.36) this.drop(choice<.12?'flow':choice<.24?'mana':'repair',time,enemy.x+.35,enemy.distance);
  }

  collect(time,heal) {
    if (this.draft) return;
    if (this.experience>=this.goal) this.gainExperience(0);
    while (!this.draft && this.drops[0]?.readyAt<=time) {
      const item = this.drops.shift();
      if (item.kind==='ward') this.barrier++;
      if (item.kind==='flow') this.regenBonus += .8;
      if (item.kind==='mana') this.mana = Math.min(this.maxMana,this.mana+28);
      if (item.kind==='repair') heal(16);
      this.emit({type:'pickup',item});
      if (item.kind==='experience') this.gainExperience(item.value);
    }
  }
}
