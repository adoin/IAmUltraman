import {PoseHold} from './pose-hold.js';

const LIMBS = [
  {side:'left',arm:[11,13,15],leg:[23,25,27]},
  {side:'right',arm:[12,14,16],leg:[24,26,28]},
];
const clamp = (value,min,max) => Math.min(max,Math.max(min,value));
const visible = (point,min=.31) => point && Number.isFinite(point.x) && Number.isFinite(point.y) &&
  (point.visibility ?? 1) >= min && (point.presence ?? 1) >= min;
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const average = (a,b) => ({x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2});
const stick = (delta,deadZone,scale) => Math.sign(delta)*clamp((Math.abs(delta)-deadZone)*scale,0,1);
const sharedShift = (first,second) => Math.sign(first)===Math.sign(second) ?
  Math.sign(first)*Math.min(Math.abs(first),Math.abs(second)) : 0;
const limbVector = (origin,end) => origin&&end ? {
  x:origin.x-end.x,y:end.y-origin.y,depth:origin.z-end.z,
} : null;

function landing(kind,point,origin) {
  const dx = point.x-origin.x;
  const dy = point.y-origin.y;
  return {
    x:clamp(.5-dx*.48,.04,.96),
    y:clamp((kind==='kick'?.66:.53)+dy*(kind==='kick'?.18:.36),.07,.94),
  };
}

function angle(a,b,c) {
  const first = [a.x-b.x,a.y-b.y,a.z-b.z];
  const second = [c.x-b.x,c.y-b.y,c.z-b.z];
  const length = Math.hypot(...first)*Math.hypot(...second);
  return length ? Math.acos(clamp(first.reduce((sum,value,index) => sum+value*second[index],0)/length,-1,1))*180/Math.PI : 0;
}

export class GestureRecognizer {
  constructor() {
    this.mode = 'forgiving';
    this.reset();
  }

  reset() {
    this.center = null;
    this.hipCenter = null;
    this.shoulderScale = null;
    this.torsoScale = null;
    this.lastTime = null;
    this.motion = new Map();
    this.sealHold = new PoseHold();
    this.guardHold = new PoseHold();
    this.seal = null;
    this.armed = null;
    this.neutralUntil = 0;
    this.walkUntil = 0;
    this.walkNeedsNeutral = false;
    this.walkAxes = [{direction:0,hold:new PoseHold()},{direction:0,hold:new PoseHold()}];
  }

  update(landmarks,time,width=640,height=480) {
    const out = {action:null,side:null,aim:null,guard:false,lean:0,moveX:0,moveDepth:0,
      seal:null,charge:0,armed:false,tracking:false,legs:false,limbs:null};
    if (!landmarks || (this.lastTime !== null && (time < this.lastTime || time-this.lastTime > 520))) this.reset();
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
    const pelvis = points[23] && points[24] ? average(points[23],points[24]) : null;
    const torso = pelvis ? distance(shoulder,pelvis) : 0;
    const roll = Math.atan2((right.y-left.y)*Math.sign(right.x-left.x||1),Math.abs(right.x-left.x));
    const xBasis = Math.cos(roll), yBasis = Math.sin(roll);
    for (const point of points) {
      if (!point) continue;
      const x = (point.x-shoulder.x)/scale, y = (point.y-shoulder.y)/scale;
      point.x = x*xBasis+y*yBasis;
      point.y = y*xBasis-x*yBasis;
      point.z = (point.z-shoulder.z)/scale;
    }

    this.center ??= shoulder.x;
    this.shoulderScale ??= scale;
    if (pelvis) this.hipCenter ??= pelvis.x;
    if (torso>height*.11) this.torsoScale ??= torso;
    out.tracking = true;
    const shift = (this.center-shoulder.x)/scale;
    const hipShift = pelvis ? (this.hipCenter-pelvis.x)/scale : 0;
    out.lean = stick(shift-hipShift,pelvis?.16:.23,2.2);
    const hips = points[23] && points[24] ? average(points[23],points[24]) : null;
    out.legs = !!hips && LIMBS.some(({leg}) => leg.every(index => points[index]));
    const easy = this.mode === 'forgiving';
    const arms = LIMBS.map(({arm}) => arm.map(index => points[index]));
    const bothArms = arms.every(limb => limb.every(Boolean));
    if (bothArms) this.checkHands(arms,time,easy,out);
    else {
      this.sealHold.reset();
      this.guardHold.reset();
      this.seal = this.armed = null;
    }
    if (out.guard || out.action) {
      this.motion.clear();
    } else {
      for (const {side,arm,leg} of LIMBS) {
        if (!this.armed && !out.seal) this.checkLimb('punch',side,arm.map(index => points[index]),time,easy,out);
        if (hips && !out.action) this.checkLimb('kick',side,leg.map(index => points[index]),time,easy,out);
        if (out.action) break;
      }
    }
    out.limbs = Object.fromEntries(LIMBS.map(({side,arm,leg})=>[side,{
      hand:limbVector(points[arm[0]],points[arm[2]]),
      foot:limbVector(points[leg[0]],points[leg[2]]),
    }]));
    if (out.action || out.seal || out.guard) {
      this.walkUntil = time+260;
      this.walkNeedsNeutral = true;
    }
    const stepX = pelvis ? stick(sharedShift(shift,hipShift),.22,2.55) : 0;
    const approach = this.torsoScale && torso>height*.11 ?
      sharedShift(scale/this.shoulderScale-1,torso/this.torsoScale-1) : 0;
    const stepDepth = stick(approach,.10,4.4);
    if (this.walkNeedsNeutral && !stepX && !stepDepth && time>=this.walkUntil) this.walkNeedsNeutral = false;
    out.moveX = this.walk(0,stepX,time);
    out.moveDepth = this.walk(1,stepDepth,time);
    return out;
  }

  walk(axis,value,time) {
    const motion = this.walkAxes[axis];
    const direction = this.walkNeedsNeutral || time<this.walkUntil ? 0 : Math.sign(value);
    if (direction!==motion.direction) {
      motion.direction = direction;
      motion.hold.reset();
    }
    return direction && motion.hold.update(true,time)>=220 ? value : 0;
  }

  checkHands(arms,time,easy,out) {
    const [[ls,le,lw],[rs,re,rw]] = arms;
    const gap = distance(lw,rw);
    const y = (lw.y+rw.y)/2;
    const z = (lw.z+rw.z)/2;
    const bends = [angle(ls,le,lw),angle(rs,re,rw)];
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
    if (this.armed) {
      const armed = this.armed;
      out.seal = armed.kind;
      out.charge = 1;
      out.armed = true;
      const releaseX = [Math.abs(lw.x-armed.left.x),Math.abs(rw.x-armed.right.x)];
      const releaseZ = [armed.left.z-lw.z,armed.right.z-rw.z];
      const threshold = easy ? .20 : .29;
      const sideIndex = releaseZ[0]+releaseX[0] > releaseZ[1]+releaseX[1] ? 0 : 1;
      const thrown = releaseZ.some(delta => delta >= threshold) ||
        (gap > armed.gap+(easy?.34:.45) && releaseX.some(delta => delta > .23));
      if (thrown && time-armed.at >= 45) {
        out.action = armed.kind;
        out.side = LIMBS[sideIndex].side;
        const wrist = sideIndex===0 ? lw : rw;
        const initial = sideIndex===0 ? armed.left : armed.right;
        out.aim = landing('cast',wrist,{x:initial.x*.65,y:initial.y});
        this.armed = null;
        this.neutralUntil = time+330;
        this.sealHold.reset();
      }
      return;
    }

    const stacked = Math.abs(lw.x-rw.x) < .35 && Math.abs(lw.y-rw.y) > .39 &&
      Math.abs(lw.y-rw.y) < .84 && y > -.26 && y < .69;
    const canSeal = time >= this.neutralUntil && z > -.92 && Math.abs((lw.x+rw.x)/2) < .55 &&
      (stacked || (gap < (easy?.55:.43) && Math.abs(lw.y-rw.y) < .35));
    const kind = canSeal && y > -1.5 && y < 1.48 ? (stacked ? 'chain' : y < -.22 ? 'lance' : y > .76 ? 'burst' : 'pulse') : null;
    if (kind !== this.seal) {
      this.seal = kind;
      this.sealHold.reset();
      if (kind) this.motion.clear();
    }
    if (!kind) return;
    out.seal = kind;
    out.charge = Math.min(1,this.sealHold.update(true,time)/(easy?185:290));
    if (out.charge < 1) return;
    this.armed = {kind,at:time,left:{...lw},right:{...rw},gap};
    out.armed = true;
  }

  checkLimb(kind,side,[origin,joint,end],time,easy,out) {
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
    const loaded = leg ? bend < (easy?154:145) && (joint.y < origin.y+.69 || depth > .17) :
      bend < (easy?151:140) && end.y < origin.y+1.12;
    if (loaded && !state.locked) {
      state.ready ??= {time,lastLoaded:time,bend,depth,reach,height};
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
    if (time-ready.time >= 38 && (thrust || extended || raised) &&
        (leg ? end.y < origin.y+2 : Math.abs(end.y-origin.y) < 1.15)) {
      out.action = kind;
      out.side = side;
      out.aim = landing(kind,end,origin);
      state.ready = null;
      state.locked = true;
    }
    if (state.locked && loaded && depth < .25 && bend < (easy?132:125)) state.locked = false;
  }
}
