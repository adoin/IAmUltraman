import {PalmGestures} from './palm-gestures.js';
import {PoseHold} from './pose-hold.js';
import {SwordGestures} from './sword-gestures.js';
import {cameraHorizontal,bodyPose} from './body-pose.js';

const LIMBS = [
  {side:'left',arm:[11,13,15],leg:[23,25,27]},
  {side:'right',arm:[12,14,16],leg:[24,26,28]},
];
const clamp = (value,min,max) => Math.min(max,Math.max(min,value));
const visible = (point,min=.31) => point && Number.isFinite(point.x) && Number.isFinite(point.y) &&
  (point.visibility ?? 1) >= min && (point.presence ?? 1) >= min;
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const average = (a,b) => ({x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2});
const limbVector = (origin,end) => origin&&end ? {
  x:origin.x-end.x,y:end.y-origin.y,depth:origin.z-end.z,
} : null;

function angle(a,b,c) {
  const first = [a.x-b.x,a.y-b.y,a.z-b.z];
  const second = [c.x-b.x,c.y-b.y,c.z-b.z];
  const length = Math.hypot(...first)*Math.hypot(...second);
  return length ? Math.acos(clamp(first.reduce((sum,value,index) => sum+value*second[index],0)/length,-1,1))*180/Math.PI : 0;
}

export class GestureRecognizer {
  constructor() {
    this.mode = 'forgiving';
    this.palmGestures = new PalmGestures();
    this.swordGestures = new SwordGestures();
    this.reset();
  }

  reset() {
    this.headCenter = null;
    this.headScreen = null;
    this.headArmed = true;
    this.lastTime = null;
    this.lastWrists = -Infinity;
    this.swordGestures.reset();
    this.palmGestures.reset();
    this.motion = new Map();
    this.sealHold = new PoseHold();
    this.guardHold = new PoseHold();
    this.seal = null;
    this.sealOrigin = null;
    this.armed = null;
    this.neutralUntil = 0;
  }

  update(landmarks,time,width=640,height=480,swordHands=null,allowRain=true,world=null,hero=null) {
    const out = {action:null,side:null,guard:false,horizontal:cameraHorizontal(landmarks),
      pose:bodyPose(landmarks,world,width,height),dodge:0,head:false,
      seal:null,charge:0,armed:false,tracking:false,legs:false,limbs:null};
    if (!landmarks || (this.lastTime !== null && (time < this.lastTime || time-this.lastTime > (hero==='sweetheart'&&this.mode==='forgiving'?950:520)))) this.reset();
    this.lastTime = time;
    if (![11,12].every(index => visible(landmarks?.[index]))) {
      this.reset();
      return out;
    }
    const points = landmarks.map(point => visible(point,.24) ?
      {x:point.x*width,y:point.y*height,z:(Number.isFinite(point.z)?point.z:0)*width} : null);
    const [left,right] = [points[11],points[12]];
    const shoulder = average(left,right);
    const scale = distance(left,right);
    if (scale < height*.065) {
      this.reset();
      return out;
    }
    const noseScreen = points[0]?.x/width;
    const roll = Math.atan2((right.y-left.y)*Math.sign(right.x-left.x||1),Math.abs(right.x-left.x));
    const xBasis = Math.cos(roll), yBasis = Math.sin(roll);
    for (const point of points) {
      if (!point) continue;
      const x = (point.x-shoulder.x)/scale, y = (point.y-shoulder.y)/scale;
      point.x = x*xBasis+y*yBasis;
      point.y = y*xBasis-x*yBasis;
      point.z = (point.z-shoulder.z)/scale;
    }

    out.tracking = true;
    const hips = points[23] && points[24] ? average(points[23],points[24]) : null;
    out.legs = !!hips && LIMBS.some(({leg}) => leg.every(index => points[index]));
    const easy = this.mode === 'forgiving';
    const nose = points[0];
    out.head = !!nose && nose.y<=-.16 && nose.y>=-1.9 && Math.abs(nose.x)<=1.15;
    if (out.head) out.dodge = this.updateHead(nose,noseScreen,easy);
    const arms = LIMBS.map(({arm}) => arm.map(index => points[index]));
    const wrists=arms.map(arm=>arm[2]);
    let signed=[false,false];
    if(hero==='sweetheart'){
      const palm=this.palmGestures.update(wrists,LIMBS.map(l=>landmarks[l.arm[2]]),swordHands??[],time,easy);
      signed=palm.open;
      out.palmReady=signed.some(Boolean);
      if(palm.action){out.action=palm.action;out.side=LIMBS[palm.index].side;out.direction=palm.direction;}
    } else if (swordHands!==null) {
      const sword=this.swordGestures.update(wrists,LIMBS.map(l=>landmarks[l.arm[2]]),swordHands,time,easy,allowRain);
      out.swordReady=sword.ready;
      signed=sword.signed;
      if (sword.action) {
        out.action=sword.action;out.side=LIMBS[sword.sideIndex].side;
      }
    } else if (wrists.every(Boolean)) {
      this.lastWrists=time;
      this.checkHands(arms,time,easy,out);
    } else if (easy && time-this.lastWrists<=250) {
      if (this.armed && wrists.some(Boolean)) {
        this.releaseSeal(wrists[0]??this.armed.left,wrists[1]??this.armed.right,time,easy,out);
      } else {
        this.sealHold.update(false,time);
        out.seal=this.seal;out.armed=!!this.armed;out.charge=this.armed?1:0;
      }
    } else {
      this.sealHold.reset();
      this.guardHold.reset();
      this.seal = this.armed = this.sealOrigin = null;
    }
    if (out.guard || out.action) {
      this.motion.clear();
    } else {
      for (const [i,{side,arm,leg}] of LIMBS.entries()) {
        if (signed[i]) this.motion.delete('punch-'+side);
        else if (!this.armed && !out.seal) this.checkLimb('punch',side,arm.map(index => points[index]),time,easy,out);
        if (hips && !out.action) this.checkLimb('kick',side,leg.map(index => points[index]),time,easy,out,hero==='sweetheart');
        if (out.action) break;
      }
    }
    out.limbs = Object.fromEntries(LIMBS.map(({side,arm,leg})=>[side,{
      hand:limbVector(points[arm[0]],points[arm[2]]),
      foot:limbVector(points[leg[0]],points[leg[2]]),
    }]));
    return out;
  }

  updateHead(nose,screenX,easy) {
    this.headCenter ??= nose.x;
    const offset = this.headCenter-nose.x;
    if (Math.abs(offset)<.12) {
      this.headArmed = true;
      this.headScreen = screenX;
    }
    if (!this.headArmed || Math.abs(offset)<(easy?.25:.32)) return 0;
    const screenOffset = this.headScreen-screenX;
    if (Math.abs(screenOffset)<.025 || Math.sign(screenOffset)!==Math.sign(offset)) return 0;
    this.headArmed = false;
    return Math.sign(offset);
  }

  checkHands(arms,time,easy,out) {
    const [[ls,le,lw],[rs,re,rw]] = arms;
    const gap = distance(lw,rw);
    const y = (lw.y+rw.y)/2;
    const z = (lw.z+rw.z)/2;
    const bends = [le?angle(ls,le,lw):180,re?angle(rs,re,rw):180];
    const guard = gap >= .68 && gap <= 1.72 && [lw,rw].every(wrist => wrist.y < .11 && wrist.y > -1.05) &&
      bends.every(bend => bend < 143) && (lw.x-rw.x)*(ls.x-rs.x) > 0;
    if (!this.armed && this.guardHold.update(guard,time) >= 115 && guard) {
      this.seal = null;
      this.sealHold.reset();
      out.guard = true;
      return;
    }

    if (this.armed && time > this.armed.at+2400) {
      this.armed = null;
      this.neutralUntil = time+180;
    }
    // A child can gather and throw in one continuous motion between sampled frames.
    const origin=this.sealOrigin;
    if (easy && !this.armed && origin && this.sealHold.recent(time) && time-origin.at>=60 &&
        time-origin.at<480 && (Math.max(distance(lw,origin.left),distance(rw,origin.right))>.42 ||
          Math.max(origin.left.z-lw.z,origin.right.z-rw.z)>.25)) {
      this.armed=origin;
    }
    if (this.armed) {
      this.releaseSeal(lw,rw,time,easy,out);
      return;
    }

    const stacked = Math.abs(lw.x-rw.x) < .35 && Math.abs(lw.y-rw.y) > .39 &&
      Math.abs(lw.y-rw.y) < .84 && y > -.26 && y < .69;
    const canSeal = time >= this.neutralUntil && z > (easy?-1.55:-.92) && Math.abs((lw.x+rw.x)/2) < (easy?.85:.55) &&
      (stacked || (gap < (easy?.83:.43) && Math.abs(lw.y-rw.y) < (easy?.52:.35)));
    let kind = canSeal && y > -1.5 && y < 1.48 ? (stacked ? 'chain' : y < -.22 ? 'lance' : y > .76 ? 'burst' : 'pulse') : null;
    if (easy && this.seal==='pulse' && canSeal && !stacked && y>-.32 && y<.86) kind='pulse';
    if (!kind && easy && this.sealHold.recent(time)) { this.sealHold.update(false,time); return; }
    if (kind !== this.seal) {
      this.seal = kind;
      this.sealOrigin=kind?{kind,at:time,left:{...lw},right:{...rw},gap}:null;
      this.sealHold.reset();
      if (kind) this.motion.clear();
    }
    if (!kind) return;
    out.seal = kind;
    out.charge = Math.min(1,this.sealHold.update(true,time)/(easy?115:290));
    if (out.charge < 1) return;
    this.armed = {kind,at:time,left:{...lw},right:{...rw},gap};
    out.armed = true;
  }

  releaseSeal(lw,rw,time,easy,out) {
    const armed = this.armed;
    const gap=distance(lw,rw);
    out.seal = armed.kind;
    out.charge = 1;
    out.armed = true;
    const releaseX = [Math.abs(lw.x-armed.left.x),Math.abs(rw.x-armed.right.x)];
    const releaseZ = [armed.left.z-lw.z,armed.right.z-rw.z];
    const travel=[distance(lw,armed.left),distance(rw,armed.right)];
    const threshold = easy ? .12 : .29;
    const sideIndex = releaseZ[0]+travel[0] > releaseZ[1]+travel[1] ? 0 : 1;
    const thrown = releaseZ.some(delta => delta >= threshold) ||
      (easy && travel.some(delta=>delta>=.26)) ||
      (gap > armed.gap+(easy?.34:.45) && releaseX.some(delta => delta > .23));
    if (thrown && time-armed.at >= 45) {
      out.action = armed.kind;
      out.side = LIMBS[sideIndex].side;
      this.armed = this.sealOrigin = this.seal = null;
      this.neutralUntil = time+330;
      this.sealHold.reset();
    }
  }

  checkLimb(kind,side,[origin,joint,end],time,easy,out,footFlick=false) {
    const id = kind+'-'+side;
    if (!origin || !joint || !end) {
      this.motion.delete(id);
      return;
    }
    const state = this.motion.get(id) ?? {ready:null,locked:false};
    this.motion.set(id,state);
    const leg = kind === 'kick';
    const bend = angle(origin,joint,end);
    const depth = origin.z-end.z;
    const reach = distance(origin,end);
    const height = origin.y-end.y;
    const loaded = leg ? bend < (easy?154:145) && (joint.y < origin.y+(footFlick?.98:.69) || depth > .17) :
      bend < (easy?151:140) && end.y < origin.y+1.12;
    const shinDepth=joint.z-end.z;
    if(footFlick && state.locked && loaded && state.releaseShin-shinDepth>(easy?.09:.15))state.locked=false;
    if (loaded && !state.locked) {
      state.ready ??= {time,lastLoaded:time,bend,depth,reach,height,shinDepth,
        shinX:end.x-joint.x,shinY:end.y-joint.y};
      state.ready.lastLoaded = time;
    }
    if (!loaded && state.locked && depth < (leg?.22:.2) && end.y > origin.y+(leg?.8:.25)) state.locked = false;
    const ready = state.ready;
    if (!ready) return;
    if (time-ready.lastLoaded > 650) {
      state.ready = null;
      return;
    }
    const thrust = depth-ready.depth > (easy?.13:.21);
    const extended = bend-ready.bend > (easy?13:17) && reach-ready.reach > (easy?.13:.19);
    const raised = leg && height-ready.height > .08 && depth > .25;
    const release=footFlick ? shinDepth-ready.shinDepth>(easy?.10:.16) ||
      (bend-ready.bend>(easy?9:14) && Math.hypot(end.x-joint.x-ready.shinX,end.y-joint.y-ready.shinY)>(easy?.085:.14))
      : thrust || extended || raised;
    if (time-ready.time >= 38 && release &&
        (leg ? end.y < origin.y+2 : Math.abs(end.y-origin.y) < 1.15)) {
      out.action = kind;
      out.side = side;
      state.ready = null;
      state.locked = true;
      state.releaseShin=shinDepth;
    }
    if (state.locked && loaded && depth < .25 && bend < (easy?132:125)) state.locked = false;
  }
}
