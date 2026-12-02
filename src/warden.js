import * as THREE from 'three';
import {ARENA} from './combat.js';

// Armored field suit. The joint hierarchy keeps the fists, feet and seal on the same body.
export class Warden {
  constructor(host) {
    this.root=new THREE.Group();
    this.root.name='Warden';
    host.scene.add(this.root);
    const mat=(color,metalness=.15)=>new THREE.MeshStandardMaterial({color,metalness,roughness:.56});
    const fabric=mat(0x283e3c),armor=mat(0x677f75,.47),dark=mat(0x344947,.38),warm=mat(0xb49569,.42);
    const light=new THREE.MeshBasicMaterial({color:0x9ef0d4});
    const joint=(parent,x,y,z)=>{
      const g=new THREE.Group();parent.add(g);g.position.set(x,y,z);return g;
    };
    const shell=(parent,x,y,z,w,h,d,material)=>{
      const m=new THREE.Mesh(new THREE.SphereGeometry(1,12,9),material);
      m.position.set(x,y,z);m.scale.set(w,h,d);parent.add(m);return m;
    };
    const plate=(parent,x,y,z,w,h,d,material,rz=0)=>{
      const m=host.box(w,h,d,material,parent,x,y,z);m.rotation.z=rz;return m;
    };
    this.torso=joint(this.root,0,.99,0);
    shell(this.torso,0,.24,0,.267,.34,.16,fabric);
    shell(this.torso,0,.32,-.036,.289,.235,.16,armor);
    shell(this.torso,0,-.005,0,.21,.13,.145,dark);
    plate(this.torso,0,.17,.14,.29,.37,.075,dark);
    for(const side of [-1,1]){
      plate(this.torso,side*.117,.24,.19,.058,.25,.044,armor,-side*.13);
      plate(this.torso,side*.067,.28,.215,.017,.12,.015,light,-side*.12);
      plate(this.torso,side*.18,.025,.09,.077,.12,.075,warm);
    }
    this.head=joint(this.torso,0,.59,-.015);
    shell(this.head,0,0,0,.155,.184,.14,dark);
    shell(this.head,0,.045,.025,.157,.14,.136,armor);
    shell(this.head,0,.012,-.099,.145,.067,.065,fabric);
    plate(this.head,0,.024,-.157,.20,.021,.012,light);
    this.arms=[];this.legs=[];
    for(const side of [-1,1]){
      const upper=joint(this.torso,.29*side,.398,0),fore=joint(upper,0,-.285,0);
      shell(upper,0,-.03,0,.127,.115,.14,armor);
      shell(upper,0,-.17,0,.088,.15,.087,fabric);
      shell(fore,0,-.115,0,.095,.15,.105,dark);
      plate(fore,side*.064,-.12,.025,.055,.162,.096,warm);
      shell(fore,0,-.275,-.016,.088,.092,.083,armor);
      this.arms.push({upper,fore});
      const thigh=joint(this.root,side*.12,.93,0),shin=joint(thigh,0,-.395,0);
      shell(thigh,0,-.175,0,.112,.232,.123,fabric);
      shell(shin,0,-.015,-.045,.102,.098,.091,armor);
      shell(shin,0,-.20,0,.09,.19,.089,dark);
      shell(shin,0,-.363,-.055,.099,.076,.162,armor);
      this.legs.push({thigh,shin});
    }
    this.seal=new THREE.Mesh(new THREE.TorusGeometry(.19,.013,6,8),light.clone());
    this.torso.add(this.seal);this.seal.position.set(0,.24,-.57);
    this.barrier=new THREE.Mesh(new THREE.RingGeometry(.38,.403,8),new THREE.MeshBasicMaterial({
      color:0x95ffd6,transparent:true,opacity:.7,side:THREE.DoubleSide}));
    this.torso.add(this.barrier);this.barrier.position.set(0,.24,-.52);
    this.root.visible=false;
  }
  update(battle,tracking,motion,dt) {
    this.root.visible=battle.status==='playing'&&battle.hero==='warden';
    if(!this.root.visible)return;
    const {action}=battle;
    const laneDelta=battle.eyeX-this.root.position.x;
    this.root.position.set(THREE.MathUtils.lerp(this.root.position.x,battle.eyeX,1-Math.exp(-dt*22)),0,ARENA.eyeOrigin);
    this.torso.rotation.z=-THREE.MathUtils.clamp(laneDelta,-.8,.8)*.13;
    const sideName=['left','right'],t=action?Math.max(0,action.age-action.windup):0;
    const power=action?Math.max(0,1-Math.abs(t-action.impact)/(action.kind==='kick'?.26:.20)):0;
    const seal=tracking?.seal||(['pulse','lance','burst','chain'].includes(action?.kind)?action.kind:null);
    this.seal.visible=!!seal&&!action?.released;
    if(this.seal.visible)this.seal.rotation.z=battle.time*2.6;
    this.barrier.visible=battle.guard;
    for(let i=0;i<2;i++){
      const sign=i?1:-1,{upper,fore}=this.arms[i],{thigh,shin}=this.legs[i];
      const selected=action?.side===sideName[i],limb=tracking?.limbs?.[sideName[i]];
      let arm=.17,elbow=.52,roll=sign*.07,leg=.02,knee=-.06;
      if(motion&&limb?.hand){
        arm=THREE.MathUtils.clamp(.65-limb.hand.y*.55+limb.hand.depth*.5,-.2,1.85);
        elbow=THREE.MathUtils.clamp(.64-limb.hand.depth*.4,.12,.95);
        roll=THREE.MathUtils.clamp(limb.hand.x*.36,-.7,.7);
      }
      if(action?.kind==='punch'&&selected){arm+=power*1.22;elbow*=1-power;}
      if(action?.kind==='kick'&&selected){leg=power*1.67;knee=-.52*Math.sin(Math.min(1,t/.27)*Math.PI);}
      if(battle.guard||seal){arm=.88;elbow=battle.guard?1.15:.61;roll=-sign*(battle.guard?.24:.39);}
      if(action?.released&&seal&&selected){arm+=power*.7;elbow*=1-power;}
      upper.rotation.set(arm,0,roll);fore.rotation.x=elbow;
      thigh.rotation.x=leg;shin.rotation.x=knee;
    }
  }
}
