import * as THREE from 'three';
import {ARENA,CREATURES} from './combat.js';
import {FIRE} from './progression.js';
import {t} from './i18n.js';

const point=(e,fraction)=>new THREE.Vector3(e.x,CREATURES[e.kind].height*fraction,ARENA.eyeOrigin-e.distance+.16);
const labels={ignite:'igniteHit',tick:'ember',blast:'blastHit',retort:'retortHit'};

export class BuffEffects {
  constructor(host) {
    this.host=host;
    this.layer=document.getElementById('buff-hits');
    this.tags=[];
    this.projected=new THREE.Vector3();
  }
  reset() {
    for(const tag of this.tags)tag.el.remove();
    this.tags=[];
  }
  event(e){
    const {lightFX:fx,battle}=this.host;
    if(e.type==='wave'){this.reset();return;}
    if(e.type==='fire-burst'){
      const at=new THREE.Vector3(e.x,CREATURES[e.enemy.kind].height*.46,ARENA.eyeOrigin-e.distance);
      fx.bloom('thermal',at,{size:2.35,life:.43,turn:.55,rise:.28});
      at.y=.085;fx.wave(at,new THREE.Vector3(0,1,0),0xff9b42,FIRE.radius,.43,true);
      return;
    }
    if(e.type==='hit' && e.critical) {
      const actor=this.host.actors.get(e.enemy.id);
      if(actor && battle.time>=(actor.nextCritical??0)){
        actor.nextCritical=battle.time+.24;
        fx.bloom('star',point(e.enemy,.62),{size:1.9,life:.25,angle:.6});
      }
    }
    if(e.type!=='fire-damage' && e.type!=='shield-retort')return;
    const kind=e.type==='shield-retort'?'retort':e.source;
    if(kind==='retort')fx.bloom('ion',point(e.enemy,.54),{size:1.5,life:.30,tint:0xadffe7});
    // A fresh tick replaces the old tick on that creature; a detonation takes
    // priority. Never paint three different numbers over the same small head.
    for(let i=this.tags.length-1;i>=0;i--){
      const prev=this.tags[i];
      if(prev.enemy===e.enemy && (kind==='blast' || prev.kind===kind ||
          (kind==='tick' && prev.kind==='ignite'))){
        prev.el.remove();this.tags.splice(i,1);
      }
    }
    const el=document.createElement('span');el.className='buff-hit';el.dataset.kind=kind;
    el.textContent=t(labels[kind])+' −'+e.damage;
    this.layer.append(el);
    this.tags.push({el,enemy:e.enemy,kind,at:point(e.enemy,kind==='blast'?.87:.67),time:battle.time,side:kind==='blast'?1:-1});
  }
  burning(actor,enemy,time) {
    if(!enemy.burn && !actor.flames)return;
    if(!actor.flames){
      actor.flames=[-.13,.14].map((x,i)=>{
        const flame=this.host.lightFX.sprite('thermal');
        flame.position.set(x,.28+i*.18,.19);
        actor.root.add(flame);
        return flame;
      });
    }
    for (const [i,flame] of actor.flames.entries()) {
      flame.visible=!!enemy.burn && enemy.hp>0;
      if(!flame.visible)continue;
      const stack=enemy.burn.stacks;
      const sway=this.host.reducedMotion.matches?0:Math.sin(time*4.1+i*2);
      flame.position.y=.29+i*.18+sway*.024;
      flame.scale.set(.43+stack*.11,.50+stack*.17+sway*.045,1);
      flame.material.rotation=sway*.13;
      flame.material.opacity=.34+stack*.14;
    }
  }
  render() {
    const {battle,camera}=this.host;
    for(let i=this.tags.length-1;i>=0;i--){
      const tag=this.tags[i],age=battle.time-tag.time;
      if(age>=.72 || battle.status!=='playing'){
        tag.el.remove();this.tags.splice(i,1);continue;
      }
      const p=this.projected.copy(tag.at).project(camera);
      tag.el.hidden=p.z< -1 || p.z>1;
      tag.el.style.left=(.5+p.x*.5)*100+'%';tag.el.style.top=(.5-p.y*.5)*100+'%';
      const lift=this.host.reducedMotion.matches?0:age*23;
      tag.el.style.transform='translate(calc(-50% + '+tag.side*14+'px),calc(-100% - '+lift+'px))';
      tag.el.style.opacity=Math.min(1,(.72-age)/.24);
    }
  }
}
