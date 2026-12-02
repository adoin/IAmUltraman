import {swordHand} from './sword-gestures.js';

export function heroGesture(hands,width,height){
  const recognized=new Set();
  for(const {points,category} of hands){
    const shape=swordHand(points,width,height);
    if(shape?.sign)recognized.add('saint');
    else if(category==='Closed_Fist')recognized.add('warden');
    else if(category==='Open_Palm')recognized.add('reserved');
    else if(shape?.fist)recognized.add('warden');
    else if(shape?.palm)recognized.add('reserved');
  }
  return recognized.size===1?[...recognized][0]:null;
}

export class HeroPickHold {
  reset(){this.candidate=null;this.elapsed=0;this.lastSeen=null;this.present=false;}
  constructor(){this.reset();}
  update(candidate,time){
    const delta=time-(this.lastSeen??time);
    if(delta<0 || delta>(this.present?450:180) || (candidate && candidate!==this.candidate))this.reset();
    if(candidate){
      if(this.present)this.elapsed+=delta;
      this.candidate=candidate;this.lastSeen=time;
    }
    this.present=!!candidate;
    const progress=Math.min(1,this.elapsed/1150);
    return {preview:this.elapsed>=180?this.candidate:null,progress,
      confirm:candidate && candidate!=='reserved' && progress===1?candidate:null};
  }
}
