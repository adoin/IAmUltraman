import * as THREE from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {ARENA,MOVES} from './combat.js';

const unit=t=>Math.max(0,Math.min(1,t));
const ease=t=>t*t*(3-2*t);

// Express the authored joint rotations in character axes, independent of Blender bone roll.
function driveJoint(bone,x,y=0,z=0) {
  const {basis,inverse,rest,turn,angles}=bone.userData.drive;
  turn.setFromEuler(angles.set(x,y,z));
  bone.quaternion.copy(inverse).multiply(turn).multiply(basis).multiply(rest);
}

export class Warden {
  constructor(host,model) {
    this.battle=host.battle;
    this.model=model;
    this.root=new THREE.Group();
    this.root.name='Warden';
    this.body=clone(model.scene);
    this.root.add(this.body);
    host.scene.add(this.root);
    this.root.scale.setScalar(1.95);
    const joint=name=>{
      const bone=this.body.getObjectByName(name);
      const basis=bone.parent.getWorldQuaternion(new THREE.Quaternion());
      bone.userData.drive={basis,inverse:basis.clone().invert(),rest:bone.quaternion.clone(),
        turn:new THREE.Quaternion(),angles:new THREE.Euler()};
      return bone;
    };
    this.torso=joint('Torso');
    this.arms=['L','R'].map(s=>({upper:joint('Upper'+s),fore:joint('Fore'+s),palm:joint('Palm'+s)}));
    this.legs=['L','R'].map(s=>({thigh:joint('Thigh'+s),shin:joint('Shin'+s),toe:joint('Toe'+s)}));
    this.seal=new THREE.Mesh(new THREE.TorusGeometry(.12,.009,6,8),new THREE.MeshBasicMaterial({color:0x9ef0d4}));
    this.root.add(this.seal);
    this.barrier=new THREE.Mesh(new THREE.RingGeometry(.25,.266,8),new THREE.MeshBasicMaterial({
      color:0x95ffd6,transparent:true,opacity:.7,side:THREE.DoubleSide}));
    this.root.add(this.barrier);this.barrier.position.set(0,.66,-.30);
    this.root.visible=false;
  }
  strikeOrigin(kind,side) {
    // Events arrive during the simulation tick, before the next rendered pose.
    this.pose(this.battle,this.tracking,this.motion);
    const i=side==='left'?0:1;
    return (kind==='kick'?this.legs[i].toe:this.arms[i].palm).getWorldPosition(new THREE.Vector3());
  }
  update(battle,tracking,motion,dt) {
    this.root.visible=battle.status==='playing'&&battle.hero==='warden';
    if(!this.root.visible)return;
    const laneDelta=battle.eyeX-this.root.position.x;
    this.root.position.set(THREE.MathUtils.lerp(this.root.position.x,battle.eyeX,1-Math.exp(-dt*22)),0,ARENA.eyeOrigin);
    this.root.rotation.z=-THREE.MathUtils.clamp(laneDelta,-.8,.8)*.13;
    const target=battle.action?.target;
    const facing=target?Math.atan2(battle.player.x-target.x,target.distance):0;
    this.root.rotation.y=THREE.MathUtils.lerp(this.root.rotation.y,facing,1-Math.exp(-dt*16));
    this.tracking=tracking;this.motion=motion;
    this.pose(battle,tracking,motion);
  }
  pose(battle,tracking,motion) {
    const {action}=battle;
    const sideName=['left','right'],kind=action?.kind,move=MOVES[kind];
    const elapsed=action?action.age-action.windup:0;
    const contact=move?.release??action?.impact??0;
    const lead=action?unit(elapsed/Math.max(.01,contact)):0;
    const wind=action&&!action.prepared&&elapsed<contact?Math.sin(Math.PI*lead):0;
    const hold=kind==='kick'?.075:.05;
    const release=action?1-ease(unit((elapsed-contact-hold)/Math.max(.08,move.end-contact-hold))):0;
    const power=ease(unit((lead-.42)/.58))*release;
    const handed=action?.side==='left'?-1:1;
    const physical=kind==='kick'||kind==='punch';
    driveJoint(this.torso,physical?-.105*power:.045*power,handed*(wind*.22-power*(physical?.46:.26)),
      handed*(kind==='kick'?.16:.045)*power);
    this.body.position.z=-power*(kind==='kick'?.07:.045);
    this.body.position.y=-wind*.02;
    const seal=tracking?.seal||(['pulse','lance','burst','chain'].includes(action?.kind)?action.kind:null);
    this.seal.visible=!!seal&&!action?.released;

    this.barrier.visible=battle.guard;
    for(let i=0;i<2;i++){
      const sign=i?1:-1,{upper,fore}=this.arms[i],{thigh,shin}=this.legs[i];
      const selected=action?.side===sideName[i],limb=tracking?.limbs?.[sideName[i]];
      let arm=.17,elbow=.52,roll=-sign*.12,leg=.02,knee=-.06;
      if(motion&&limb?.hand){
        arm=THREE.MathUtils.clamp(.65-limb.hand.y*.55+limb.hand.depth*.5,-.2,1.85);
        elbow=THREE.MathUtils.clamp(.64-limb.hand.depth*.4,.12,.95);
        roll=THREE.MathUtils.clamp(limb.hand.x*.36,-.7,.7);
      }
      if(kind==='punch'){
        if(selected){arm+=1.47*power-.27*wind;elbow=elbow*(1-power)+.63*wind;}
        else {arm+=.27*wind-.18*power;elbow+=.37*power;}
      }
      if(kind==='kick'&&selected){leg=.76*wind+1.60*power;knee=-1.18*wind-.07*power;}
      if(battle.guard||seal){arm=.88;elbow=battle.guard?1.15:.61;roll=-sign*(battle.guard?.24:.39);}
      if(seal && power>0 && (selected||kind==='burst'||kind==='pulse')){
        arm+=power*(kind==='lance'?.83:.59);elbow*=1-power;roll+=sign*power*(kind==='burst'?.56:.26);
      }
      driveJoint(upper,arm,0,roll);driveJoint(fore,elbow);
      driveJoint(thigh,leg);driveJoint(shin,knee);
    }
    if(this.seal.visible){
      const pos=this.arms[0].palm.getWorldPosition(new THREE.Vector3());
      pos.lerp(this.arms[1].palm.getWorldPosition(new THREE.Vector3()),.5);
      this.seal.position.copy(this.root.worldToLocal(pos));
      this.seal.position.z-=.05;this.seal.rotation.z=battle.time*2.6;
      this.seal.material.color.set(MOVES[seal].color);
    }
  }
}
