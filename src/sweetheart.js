import * as THREE from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {ARENA,MOVES} from './combat.js';
import {AvatarPose} from './avatar-pose.js';
import {SweetheartPose} from './sweetheart-pose.js';
import {pullStone,castField,witchHit} from './sweetheart-magic.js';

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
    this.pose=new SweetheartPose(this.body);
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
    const {action,time,lateralSpeed}=battle,reduced=this.host.reducedMotion.matches;
    const bank=THREE.MathUtils.clamp(lateralSpeed/5.6,-1,1);
    const lift=this.pose.sample(action,time,bank,reduced);
    const hover=.60+(reduced?0:.055*Math.sin(time*2.1))+lift;
    this.root.position.set(battle.eyeX,hover,ARENA.eyeOrigin);
    this.root.rotation.z=-battle.dodgeOffset*.16-bank*.075;
    const targetYaw=!motion && action?.target?Math.atan2(battle.player.x-action.target.x,action.target.distance):0;
    this.root.rotation.y=THREE.MathUtils.lerp(this.root.rotation.y,targetYaw,1-Math.exp(-dt*15));
    this.driver.apply(motion?tracking?.pose:null,dt,0,this.pose.accents);
    this.root.position.y-=.27*this.driver.crouch;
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
      star.rotation.set(.12+t*.23,Math.sin(t*Math.PI)*.58,t*2.4);star.scale.setScalar(size*(.8+.2*Math.sin(t*Math.PI)));
    });
  }
  event(event){
    const {type,action}=event,move=MOVES[action.kind];
    if(type==='hit'){witchHit(this.host,event);return;}
    if(type!=='action' || !action.target)return;
    if(move.basic){
      const j=this.pose.joints[action.side==='left'?0:1];
      pullStone(this.host,action,action.kind==='candyHeel'?j.Toe:j.Palm);
    }else{
      castField(this.host,action,(...args)=>this.fly(...args));
    }
  }
}
