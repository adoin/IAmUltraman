import * as THREE from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {ARENA,CREATURES,MOVES} from './combat.js';
import {AvatarPose,prepareJoint,driveJoint} from './avatar-pose.js';

const vec=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const colors=[0xff8dd0,0xc8a1ff,0xffca7a];

function sugarStar(color){
  // Two faceted faces meet at a thin rim, like a cut piece of rock candy.
  const positions=[];
  for(let i=0;i<10;i++){
    const tip=j=>{
      const r=j%2?.42:1, a=Math.PI/2+j*Math.PI/5;
      return [Math.cos(a)*r,Math.sin(a)*r,0];
    };
    const a=tip(i),b=tip(i+1);
    positions.push(0,0,.34,...a,...b,0,0,-.34,...b,...a);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.computeVertexNormals();
  const material=new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.25,roughness:.23,metalness:.36});
  return new THREE.Mesh(geometry,material);
}

export class Sweetheart {
  constructor(host,asset){
    this.host=host;
    this.root=new THREE.Group();
    this.root.name='Sweetheart';
    this.body=clone(asset.scene);
    this.root.add(this.body);host.scene.add(this.root);
    this.root.scale.setScalar(1.86);
    this.root.visible=false;
    this.joints=['L','R'].map(side=>Object.fromEntries(['Upper','Fore','Palm','Thigh','Shin','Toe'].map(
      key=>[key,prepareJoint(this.body,key+side)])));
    this.torso=prepareJoint(this.body,'Torso');
    this.driver=new AvatarPose(this.root,{torso:'Torso',head:'Head',wrist:'Palm',ankle:'Toe'});
    this.stars=colors.map((color,i)=>{
      const star=sugarStar(color);
      this.root.add(star);
      star.position.set([-.205,.205,0][i],[.64,.64,.49][i],.175);
      return star;
    });
  }
  update(dt,tracking,motion){
    const battle=this.host.battle;
    this.root.visible=battle.hero==='sweetheart' && battle.status==='playing';
    if(!this.root.visible)return;
    this.driver.restore();
    const {action,time,lateralSpeed,stride}=battle,kind=action?.kind;
    const strength=action?Math.sin(Math.PI*Math.min(1,action.age/MOVES[kind].end)):0;
    const pace=Math.min(1,Math.abs(lateralSpeed)/4);
    this.root.position.set(battle.eyeX,Math.abs(Math.sin(stride))*.035*pace,ARENA.eyeOrigin);
    this.root.rotation.z=-battle.dodgeOffset*.14-lateralSpeed*.012;
    driveJoint(this.torso,-strength*.09,kind==='push'?(action.direction*.44*strength):0);
    for(const [i,j] of this.joints.entries()){
      const side=i?1:-1,active=action?.side===(i?'right':'left'),step=Math.sin(stride+Math.PI*i)*pace;
      let arm=.14+.20*step,fore=.22,spread=-side*.07,leg=.24*Math.max(step,0);
      if(kind==='gather'){arm+=1.12*strength;spread-=side*.47*strength;fore+=.43*strength;}
      if(kind==='starfall'){arm+=2.4*strength;fore+=.2*strength;}
      if(active && kind==='lift'){arm+=1.7*strength;fore+=.50*strength;}
      if(active && kind==='push'){arm+=1.02*strength;spread+=action.direction*strength;}
      if(active && kind==='candyFist')arm+=1.35*strength;
      if(active && kind==='candyHeel')leg+=1.46*strength;
      driveJoint(j.Upper,arm,0,spread);driveJoint(j.Fore,fore);
      driveJoint(j.Thigh,leg,0,step*.26);driveJoint(j.Shin,-.46*Math.max(step,0));
    }
    this.driver.apply(motion?tracking?.pose:null,dt,pace);
    this.root.position.y-=this.driver.crouch*.8;
    const reduced=this.host.reducedMotion.matches;
    this.stars.forEach((star,i)=>{
      const charged=i<battle.cores;
      star.scale.setScalar(charged?.075:.043);
      star.material.color.setHex(charged?colors[i]:0x805877);
      star.material.emissiveIntensity=charged?1.05:0;
      star.rotation.set(.14,reduced?0:Math.sin(time*1.6+i)*.5,i-.8);
      star.position.y=[.64,.64,.49][i]+(reduced?0:.017*Math.sin(time*2.1+i));
    });
  }
  fly(from,to,size,color,life,arc=0){
    const host=this.host,star=sugarStar(color);
    host.lightFX.animate(star,life,t=>{
      star.position.lerpVectors(from,to,t);star.position.y+=arc*Math.sin(Math.PI*t);
      star.rotation.set(t*1.6,t*3,t*2.4);star.scale.setScalar(size*(.8+.2*Math.sin(t*Math.PI)));
    });
  }
  event({type,action,enemy}){
    const host=this.host,fx=host.lightFX,{kind}=action, color=MOVES[kind].color;
    const t=enemy??action.target;
    if(!t)return;
    const floor=vec(t.x,.08,ARENA.eyeOrigin-t.distance);
    const center=floor.clone().add(vec(0,CREATURES[t.kind].height*.50,0));
    if(t.lift?.end>host.battle.time)center.y+=1;
    if(type==='launch'){
      const limb=this.joints[action.side==='left'?0:1][kind==='candyHeel'?'Toe':'Palm'];
      this.fly(limb.getWorldPosition(vec()),center,.18,color,action.impact-MOVES[kind].release,.18);
    }
    if(type==='action' && !MOVES[kind].basic){
      if(kind==='starfall'){
        for(let i=0;i<action.cores;i++)this.fly(center.clone().add(vec((i-(action.cores-1)/2)*1.5,5+i*.35,-.4)),center,.48+.13*action.cores,colors[i],action.impact);
      }else if(kind==='gather'){
        for(let i=0;i<6;i++){
          const a=i*Math.PI/3;
          this.fly(center.clone().add(vec(Math.cos(a)*2.7,.3,Math.sin(a)*2.7)),center,.17,colors[i%3],action.impact,.3);
        }
      }else if(kind==='lift'){
        this.fly(floor,center.clone().add(vec(0,1.2,0)),.34,color,.33);
      }else{
        this.fly(center.clone().add(vec(-action.direction*1.5,0,0)),center,.36,color,action.impact);
      }
    }
    if(type==='hit'){
      fx.bloom('star',center,{tint:color,size:kind==='starfall'?2.4+action.cores*.5:1.35,life:.35,rise:.14});
      if(kind==='lift'||kind==='gather'||kind==='starfall')fx.wave(floor,vec(0,1,0),color,
        kind==='starfall'?2.4+action.cores:kind==='gather'?2.4:1.5,.45,true);
      if(kind==='push')fx.wave(center,vec(action.direction,.18,.35).normalize(),color,1.7,.32);
    }
  }
}
