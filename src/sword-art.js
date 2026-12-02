import * as THREE from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {AvatarPose} from './avatar-pose.js';
import {lightRibbon,revealRibbon,shapeRibbon} from './combat-light.js';
import {ARENA,CREATURES,MOVES} from './combat.js';

const vec=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const clamp=THREE.MathUtils.clamp;
const gold=0xffc451, jade=0x9cfff0;
const smooth=t=>t*t*(3-2*t);
const zAt=distance=>ARENA.eyeOrigin-distance;
const centerOf=enemy=>vec(enemy.x,CREATURES[enemy.kind].height*.53,zAt(enemy.distance));

// One faceted jian silhouette, including the central ridge, guard, grip and pommel.
function bladeGeometry() {
  const vertices=[],colors=[];
  function tri(a,b,c,color) {
    vertices.push(...a,...b,...c);
    const {r,g,b:blue}=new THREE.Color(color);
    for (let i=0;i<3;i++) colors.push(r,g,blue);
  }
  // A diamond section catches light on both faces; the fuller and cutting edges
  // remain legible as the blade banks. All repeated blades share this geometry.
  const sections=[[.035,.045,.016],[.11,.071,.024],[.20,.059,.022],[.72,.047,.017],[.90,.032,.012],[1,0,0]];
  for(let i=0;i<sections.length-1;i++)for(const face of [-1,1]){
    const row=([y,w,z])=>[[-w,y,0],[-.78*w,y,face*z*.44],[0,y,face*z],[.78*w,y,face*z*.44],[w,y,0]];
    const a=row(sections[i]),b=row(sections[i+1]);
    for(let k=0;k<4;k++){
      const tint=[0xeaffff,0x9dd5d8,0xc6e4df,0xfff7d9][k];
      tri(a[k],b[k],b[k+1],tint);tri(a[k],b[k+1],a[k+1],tint);
    }
  }
  function plate(shape,depth,front,bevel){
    const low=shape.map(([x,y])=>[x,y,-depth]),high=shape.map(([x,y])=>[x,y,depth]);
    const center=shape.reduce((a,[x,y])=>[a[0]+x/shape.length,a[1]+y/shape.length],[0,0]);
    for(let i=0;i<shape.length;i++){
      const j=(i+1)%shape.length;
      tri([...center,depth*1.7],high[i],high[j],front);tri([...center,-depth],low[j],low[i],front);
      tri(low[i],high[i],high[j],bevel);tri(low[i],high[j],low[j],bevel);
    }
  }
  plate([[-.023,-.18],[-.025,.025],[.025,.025],[.023,-.18]],.018,0x648e8d,0xc7ab76);
  for(const x of [-1,1])plate([[0,.065],[x*.086,.075],[x*.15,.117],[x*.126,.044],[x*.055,.006],[0,-.018]],.018,0xf7dfac,0xa08d69);
  plate([[0,-.23],[-.042,-.185],[0,-.15],[.042,-.185]],.018,0xffde94,0x77a39a);
  for(let i=0;i<3;i++)plate([[-.026,-.14+i*.044],[-.026,-.13+i*.044],[.026,-.118+i*.044],[.026,-.128+i*.044]],.021,0xe7ce9f,0xa39477);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  return g;
}
function phantom(color,opacity=1) {
  const mat=new THREE.MeshBasicMaterial({color,vertexColors:true,side:THREE.DoubleSide,transparent:true,
    opacity,toneMapped:false,depthWrite:false});
  // Local blade coordinates also work on the instanced volley. Keep the spine and
  // silver cutting edge bright while the tinted facets carry the silhouette.
  mat.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 bladeLocal;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nbladeLocal=position;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 bladeLocal;')
      .replace('#include <color_fragment>',`#include <color_fragment>
        if(bladeLocal.y>.095){
          float ridge=exp(-abs(bladeLocal.x)*200.);
          float edge=exp(-abs(bladeLocal.z)*220.);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.98,.88),min(.92,ridge*.82+edge*.65));
        }`);
  };
  return mat;
}

// A tapered translucent ribbon follows the blade across the target plane.
function cutRibbon(vertical) {
  const pos=[],colors=[],indices=[],slices=34;
  for(let i=0;i<=slices;i++){
    const u=i/slices, arch=Math.sin(u*Math.PI), x=vertical?.58*arch:(u-.5)*12;
    const y=vertical?(1-u)*6:arch*.80-u*.92;
    const half=(vertical?.25:.34)*arch;
    for(const [offset,c,a] of [[-1,0x5ee3d8,0],[-.12,0xbbfff5,.54],[.10,0xfffbe1,.90],[1,0x85eae5,0]]){
      const tint=new THREE.Color(c);
      pos.push(x+(vertical?offset*half:0),y+(vertical?0:offset*half),.13+arch*.5);
      colors.push(tint.r,tint.g,tint.b,a);
    }
    if(i) for(let k=0;k<3;k++){const b=(i-1)*4+k;indices.push(b,b+1,b+4,b+1,b+5,b+4);}
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));g.setIndex(indices);
  return new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,side:THREE.DoubleSide,
    depthWrite:false,toneMapped:false,blending:THREE.AdditiveBlending}));
}

function fallingTrail() {
  const pos=[],col=[],idx=[];
  for(const [offset,width,length,alpha] of [[0,.04,1.9,.76],[-.047,.028,1.35,.31],[.047,.023,1.6,.33]]){
    const first=pos.length/3;
    for(const [y,w,a] of [[.89,.1,0],[.35,1,alpha],[-.38,.84,alpha*.64],[-length,.07,0]]){
      pos.push(offset-width*w,y,0,offset+width*w,y,0);col.push(1,.79,.35,a,1,.93,.66,a);
    }
    for(let k=0;k<3;k++){const n=first+k*2;idx.push(n,n+1,n+2,n+1,n+3,n+2);}
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,4));g.setIndex(idx);
  return new THREE.InstancedMesh(g,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,
    toneMapped:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending}),100);
}
function glowTexture() {
  const canvas=document.createElement('canvas'); canvas.width=canvas.height=64;
  const ctx=canvas.getContext('2d'),grad=ctx.createRadialGradient(32,32,0,32,32,32);
  grad.addColorStop(0,'#fffbdc');grad.addColorStop(.18,'#ffdd72');grad.addColorStop(.45,'#e99a285e');grad.addColorStop(1,'#ff890000');
  ctx.fillStyle=grad;ctx.fillRect(0,0,64,64);
  const texture=new THREE.CanvasTexture(canvas); texture.colorSpace=THREE.SRGBColorSpace;
  return texture;
}

export class SwordArt {
  constructor(host,model) {
    this.host=host;
    this.model=model;
    this.geo=bladeGeometry();
    this.matrix=new THREE.Object3D();
    this.bladeFrame=new THREE.Matrix4();
    this.rainMesh=new THREE.InstancedMesh(this.geo,phantom(gold),100);
    this.rainMesh.count=0;this.rainMesh.frustumCulled=false;host.scene.add(this.rainMesh);
    this.trails=fallingTrail();this.trails.count=0;this.trails.frustumCulled=false;
    this.trails.instanceMatrix=this.rainMesh.instanceMatrix;host.scene.add(this.trails);
    this.glow=glowTexture();
    this.falling=[];
    this.actor=clone(model.scene);
    this.actor.name='SwordSaintPlayer';
    this.actor.scale.setScalar(2.04);
    this.actor.visible=false;
    host.scene.add(this.actor);
    this.driver=new AvatarPose(this.actor,{torso:'Body',head:'Head',wrist:'Wrist',ankle:'Ankle',reverse:true});
    this.robe=this.actor.getObjectByName('Robe');
    this.robeBase=this.robe.quaternion.clone();
    this.mixer=new THREE.AnimationMixer(this.actor);
    this.clips=Object.fromEntries(model.animations.map(clip=>[clip.name,this.mixer.clipAction(clip)]));
    this.castingArm=this.actor.getObjectByName('ForeR');
    const rest=this.castingArm.getWorldQuaternion(new THREE.Quaternion());
    this.fingerAxis=vec(.022,.069,.071).normalize().applyQuaternion(rest.invert());
    this.authoredArm=this.castingArm.quaternion.clone();
    this.eyes=['EyeLightL','EyeLightR'].map(name=>{
      const lid=this.actor.getObjectByName(name);
      lid.material=new THREE.MeshBasicMaterial({color:0xfff5b2,side:THREE.DoubleSide,toneMapped:false});
      const flare=new THREE.Sprite(new THREE.SpriteMaterial({
        map:this.glow,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false}));
      flare.scale.set(.105,.049,1);
      host.scene.add(flare);
      return {lid,flare};
    });
    this.eyeLight=new THREE.PointLight(0xffbf46,0,.95,2);
    host.scene.add(this.eyeLight);
    this.reset();
  }
  reset() {
    this.driver.reset();
    this.falling.length=0;
    this.rainMesh.count=this.trails.count=0;
    this.mixer.stopAllAction();
    this.clips.float.reset().play();
    this.pose=null;this.turn=0;this.lookTime=0;
    this.pendingBlade=null;
    this.actor.visible=false;
    this.setEyes(false);
  }
  setEyes(lit) {
    for(const {lid,flare} of this.eyes) lid.visible=flare.visible=lit;
    if(!lit)this.eyeLight.intensity=0;
  }
  playPose(kind,duration) {
    const next=this.clips[kind];
    if (this.pose && this.pose!==next)this.pose.fadeOut(.12);
    next.reset().setLoop(THREE.LoopOnce,1).setDuration(duration).fadeIn(.08).play();
    this.pose=next;
  }
  event(event) {
    const {action,enemy,type}=event;
    if (type==='blade-fall') {this.falling.push({blade:event.blade,age:0});return;}
    if (!action || !MOVES[action.kind]?.sword) return;
    const basic=MOVES[action.kind].basic;
    if(type==='launch' && basic){this.pendingBlade=action;return;}
    if (type==='action') {
      if(basic)return;
      const duration=action.kind==='rain'?.85+action.blades*.024:action.kind==='counter'?1:.52;
      this.playPose(action.kind,duration);
      if(action.kind==='rain') {this.lookTime=duration;this.heavenArray(action,duration);}
      else this.stroke(action);
    } else if (type==='hit') {
      if (action.kind==='rain' && action.fallen%3!==1 && enemy.hp>0) return;
      const pos=enemy===action.target?this.host.impactPoint(action):centerOf(enemy);
      if (event.impactAt) {pos.x+=event.impactAt.x-enemy.x;pos.z+=enemy.distance-event.impactAt.distance;}
      const fx=this.host.lightFX;
      if(basic){
        fx.bloom('silk',pos,{size:.86,aspect:1.72,life:.22,angle:action.kind==='heelBlade'?1.07:-.27});
        fx.bloom('star',pos,{size:.88,life:.16,tint:0xc6fff2});
        return;
      }
      if(action.kind==='counter') {
        const origin=vec(this.host.battle.eyeX,1.40,ARENA.eyeOrigin-.50);
        const curve=new THREE.QuadraticBezierCurve3(origin,origin.clone().lerp(pos,.5).add(vec(.38,.61,0)),pos);
        const echo=lightRibbon(curve,this.host.camera,.15,jade);
        fx.animate(echo,.26,t=>revealRibbon(echo,.65+2*t,t*.97,1-t));
      }
      if(action.kind==='rain')fx.bloom('star',pos,{size:1.25,life:.20,angle:action.fallen*.65});
      else fx.bloom('silk',pos,{size:2.2,aspect:1.35,life:.32,angle:action.kind==='cleave'?1.4:-.15});
      this.shards(pos,action.kind==='rain'?gold:jade,action.kind==='cleave'?1.6:1);
      if (action.kind==='cleave'||action.kind==='counter') fx.wave(vec(pos.x,.08,pos.z),vec(0,1,0),jade,action.kind==='cleave'?3.2:1.6,.46);
      this.host.kickback=action.kind==='rain'?.025:.083;
    }
  }
  heavenArray(action,life){
    const target=centerOf(action.target),host=this.host;
    const root=new THREE.Group();
    root.position.set(target.x,target.y+2.85,target.z-.35);
    root.rotation.x=-Math.PI*.27;
    const mat=new THREE.ShaderMaterial({uniforms:{time:{value:0},veil:{value:0}},side:THREE.DoubleSide,
      depthWrite:false,transparent:true,toneMapped:false,blending:THREE.AdditiveBlending,
      vertexShader:'varying vec2 at;void main(){at=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec2 at;uniform float time,veil;
        float ring(float r,float radius,float sharp){return exp(-abs(r-radius)*sharp);}
        void main(){float r=length(at),a=atan(at.y,at.x);
          float segments=.38+.62*smoothstep(-.65,-.31,cos(10.*a-time));
          float rim=ring(r,.82,125.)+ring(r,.858,180.)*.69;
          float braid=ring(r,.665+.028*cos(6.*a+time),185.)*.8;
          float ticks=ring(r,.747,34.)*pow(max(0.,cos(a*48.+time)),18.);
          float mist=ring(r,.80,18.)*.16;
          float ink=(rim*segments+braid+ticks*.8+mist)*veil;
          gl_FragColor=vec4(mix(vec3(.94,.44,.10),vec3(1.,.94,.66),min(1.,rim+ticks)),ink);
          #include <colorspace_fragment>
        }`});
    const disc=new THREE.Mesh(new THREE.PlaneGeometry(2,2),mat);root.add(disc);
    const radius=1.65+Math.min(1,action.blades/100)*.85;
    host.lightFX.animate(root,life,t=>{
      const gain=smooth(clamp(t*life/.24,0,1)),fade=smooth(clamp((1-t)*life/.38,0,1));
      root.scale.setScalar(radius*(.46+.54*gain));
      mat.uniforms.time.value=t*life*(host.reducedMotion.matches?.45:1.15);
      mat.uniforms.veil.value=gain*fade*.80;
    });
  }
  basicPose(action,tracked){
    if(!action || !MOVES[action.kind].basic)return tracked;
    const kick=action.kind==='heelBlade',side=action.side==='left'?'L':'R',sign=side==='L'?-1:1;
    const reach=smooth(clamp(action.age/MOVES[action.kind].release,0,1))*
      (1-smooth(clamp((action.age-.18)/.27,0,1)));
    const bones={};
    if(kick){
      bones['Thigh'+side]=vec(sign*.12,-1+reach*.96,-reach*1.15).normalize();
      bones['Shin'+side]=vec(sign*.1,-1+reach*.92,-reach*.92).normalize();
    }else{
      bones['Upper'+side]=vec(sign*.32,-.8+.94*reach,-.16-reach*.84).normalize();
      bones['Fore'+side]=vec(-sign*.12,-.32+reach*.46,-.46-reach).normalize();
    }
    if(!tracked)return {bones,crouch:0};
    // A small recognized strike gets a short follow-through on that limb.
    // All other joints continue to mirror the camera throughout the attack.
    for(const key of Object.keys(bones)){
      if(tracked.bones[key])bones[key].lerp(tracked.bones[key],1-.20*reach).normalize();
    }
    return {...tracked,bones:{...tracked.bones,...bones}};
  }
  flyBlade(action){
    const {host}=this,kick=action.kind==='heelBlade',left=action.side==='left',sign=left?-1:1;
    const limb=this.actor.getObjectByName((kick?'Ankle':'Wrist')+(left?'L':'R'));
    const start=limb.getWorldPosition(vec()),end=host.impactPoint(action);
    const control=start.clone().lerp(end,.42);
    control.x+=sign*(kick?.85:.18);control.y+=kick?.68:.16;
    const path=new THREE.QuadraticBezierCurve3(start,control,end);
    const root=new THREE.Group(),edge=new THREE.Mesh(this.geo.clone(),phantom(MOVES[action.kind].color));
    root.name=action.kind;
    const trail=lightRibbon(path,host.camera,kick?.19:.11,kick?0x8cd7f9:jade);
    root.add(trail,edge);
    const tangent=vec(),right=vec(),normal=vec(),frame=new THREE.Matrix4();
    host.lightFX.bloom('silk',start,{size:kick?.81:.54,life:.18,angle:kick?sign*.86:sign*.18});
    const flight=MOVES[action.kind].impact-MOVES[action.kind].release;
    const extra=.10,late=clamp(action.age-MOVES[action.kind].release,0,flight);
    const life=flight+extra-late;
    host.lightFX.animate(root,life,t=>{
      const age=late+t*life,u=clamp(age/flight,0,1);
      if(action.target?.hp>0 && u<1){
        const goal=host.impactPoint(action);
        if(path.v2.distanceToSquared(goal)>.0009){
          path.v2.copy(goal);path.updateArcLengths();shapeRibbon(trail,path,host.camera,kick?.19:.11);
        }
      }
      path.getPoint(u,edge.position);path.getTangent(u,tangent);
      tangent.x+=sign*(kick?.16:.30);tangent.y+=kick?.21:.33;tangent.normalize();
      right.crossVectors(tangent,normal.copy(host.camera.position).sub(edge.position)).normalize();
      normal.crossVectors(right,tangent).normalize();
      edge.quaternion.setFromRotationMatrix(frame.makeBasis(right,tangent,normal));edge.rotateY(sign*.24);
      const fade=1-clamp((age-flight)/extra,0,1);
      edge.scale.set(.96,kick?1.00:.88,1).multiplyScalar(fade);
      revealRibbon(trail,u+.02,u-.42+.40*(1-fade),fade);
    });
  }
  stroke(action) {
    const {host}=this,kind=action.kind;
    const target=action.target?centerOf(action.target):vec(host.battle.eyeX,1,-4);
    const root=new THREE.Group(),mat=phantom(jade,.94);
    const count=kind==='counter'?4:3,blade=new THREE.InstancedMesh(this.geo.clone(),mat,count);
    for(let i=0;i<count;i++)blade.setColorAt(i,new THREE.Color(kind==='counter'||i===0?0xffffff:i===1?0x77bdb4:0x416e79));
    blade.frustumCulled=false;root.add(blade);host.scene.add(root);
    const life=kind==='counter'?1:kind==='cleave'?.52:.43;
    let ribbon=null;
    if(kind!=='counter') {
      ribbon=cutRibbon(kind==='cleave');
      ribbon.position.copy(target);
      if(kind==='sweep') ribbon.position.x=host.battle.eyeX;
      root.add(ribbon);
    }
    const silk=host.lightFX.sprite('silk');
    root.add(silk);
    silk.material.rotation=kind==='cleave'?1.44:kind==='counter'?.65:-.13;
    if(kind==='counter')silk.position.set(host.battle.eyeX,1.56,ARENA.eyeOrigin-.92);
    else silk.position.copy(target).add(vec(0,kind==='cleave'?1.5:.35,.45));
    const pose=(r,i)=>{
      const m=this.matrix,k=clamp(r-i*.065,0,1),stroke=smooth(clamp(k/.59,0,1));
      if (kind==='sweep') {
        m.position.set(host.battle.eyeX-5.7+stroke*7.4,target.y+.9-stroke*1.15,target.z+.6+i*.09);
        m.rotation.set(.12,.02,-.85-stroke*1.2);m.scale.set(.7,1,1).multiplyScalar(5.2-i*.32);
      } else if (kind==='cleave') {
        m.position.set(target.x-.15,target.y+6.4-stroke*5.05,target.z+.24+i*.13);
        m.rotation.set(-.16,.08,Math.PI-.28+.28*stroke);m.scale.setScalar(4.5-i*.34);
      } else {
        const angle=i*Math.PI*.5+k*2.25;
        m.position.set(host.battle.eyeX+Math.cos(angle)*.75,1.42+Math.sin(angle)*.43,ARENA.eyeOrigin-.43-Math.sin(angle)*.29);
        m.rotation.set(.27,.18*Math.cos(angle),angle-.65);m.scale.setScalar(.58);
      }
      m.updateMatrix();blade.setMatrixAt(i,m.matrix);
    };
    const update=r=>{
      for(let i=0;i<count;i++)pose(r,i);
      blade.instanceMatrix.needsUpdate=true;mat.opacity=.90*(1-smooth(clamp((r-.66)/.34,0,1)));
      const span=kind==='counter'?1.8:kind==='cleave'?6.7:10.2;
      const opening=smooth(clamp(r/.40,0,1));
      silk.scale.set(span*(.18+.82*opening),span*.72,1);
      silk.material.opacity=Math.sin(Math.PI*r)**.8*(kind==='counter'?.68:.92);
      if(ribbon){
        const end=Math.floor(34*smooth(clamp(r/.56,0,1)));
        const start=Math.floor(34*smooth(clamp((r-.40)/.60,0,1)));
        ribbon.geometry.setDrawRange(start*18,(end-start)*18);ribbon.material.opacity=mat.opacity;
      }
    };
    update(0);host.effects.push({root,age:0,life,update});
  }
  shards(pos,color,scale) {
    const geometry=new THREE.OctahedronGeometry(1),material=new THREE.MeshBasicMaterial({color,toneMapped:false,transparent:true,depthWrite:false});
    const count=this.host.reducedMotion.matches?5:10,root=new THREE.InstancedMesh(geometry,material,count);
    root.position.copy(pos);root.frustumCulled=false;this.host.scene.add(root);
    const flash=new THREE.Sprite(new THREE.SpriteMaterial({map:this.glow,color,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
    root.add(flash);
    const update=r=>{
      for(let i=0;i<count;i++) {
        const a=i*2.39996,reach=(.34+r*1.36)*scale,m=this.matrix;
        m.position.set(Math.cos(a)*reach,Math.sin(a)*reach*(.66+(i%3)*.13),Math.sin(i*1.7)*r*.6);
        m.rotation.set(0,0,a-Math.PI/2);m.scale.set(.014,(.09+i%4*.045)*(1-r)+.025,.013).multiplyScalar(scale);
        m.updateMatrix();root.setMatrixAt(i,m.matrix);
      }
      root.instanceMatrix.needsUpdate=true;material.opacity=1-r;
      flash.scale.setScalar((1-r)*scale*1.9);flash.material.opacity=(1-r)**2;
    };
    update(0);this.host.effects.push({root,age:0,life:.26,update});
  }
  update(dt,tracking,motion) {
    const {battle,clock}=this.host;
    this.actor.visible=battle.status==='playing' && battle.hero==='saint';
    this.lookTime=Math.max(0,this.lookTime-dt);
    // The camera stays behind the player. The caster pivots and looks back over his shoulder.
    const glow=this.actor.visible && this.lookTime>0;
    const desired=glow?smooth(clamp(this.lookTime/.32,0,1)):0;
    this.turn=THREE.MathUtils.lerp(this.turn,desired,1-Math.exp(-dt*12));
    const yaw=Math.PI-this.turn*2.47;
    const bank=clamp(battle.lateralSpeed/5.6,-1,1);
    this.actor.rotation.set(0,yaw,-battle.dodgeOffset*.13-bank*.095);
    this.actor.position.set(battle.eyeX,.31+Math.sin(battle.time*2)*.04+Math.abs(bank)*.055,ARENA.eyeOrigin);
    this.driver.restore();
    this.robe.quaternion.copy(this.robeBase);
    this.castingArm.quaternion.copy(this.authoredArm);
    if(this.actor.visible)this.mixer.update(dt);
    this.authoredArm.copy(this.castingArm.quaternion);
    this.robeBase.copy(this.robe.quaternion);
    this.robe.rotateZ(bank*.12);
    if(this.actor.visible){
      this.driver.apply(this.basicPose(battle.action,motion?tracking?.pose:null),dt);
      this.actor.position.y-=this.driver.crouch*.34;
    }
    if(this.pendingBlade){this.flyBlade(this.pendingBlade);this.pendingBlade=null;}
    this.setEyes(glow);
    if(glow){
      // Keep the actual sword fingers pointing into the falling blades as the body turns.
      const world=this.castingArm.getWorldQuaternion(new THREE.Quaternion());
      const adjust=new THREE.Quaternion().setFromUnitVectors(this.fingerAxis.clone().applyQuaternion(world),vec(0,1,0));
      const parent=this.castingArm.parent.getWorldQuaternion(new THREE.Quaternion());
      if(!motion || !tracking?.pose?.bones.ForeR)
        this.castingArm.quaternion.slerp(parent.invert().multiply(adjust).multiply(world),this.turn);
      this.actor.updateMatrixWorld(true);
      for(const {lid,flare} of this.eyes){
        lid.skeleton.update();
        lid.localToWorld(lid.getVertexPosition(8,flare.position));
        flare.position.x+=Math.sin(yaw)*.012;
        flare.position.z+=Math.cos(yaw)*.012;
        flare.material.opacity=.91+.08*Math.sin(clock*6);
      }
      this.eyeLight.position.copy(this.eyes[0].flare.position).lerp(this.eyes[1].flare.position,.5);
      this.eyeLight.position.x+=Math.sin(yaw)*.17;this.eyeLight.position.z+=Math.cos(yaw)*.17;
      this.eyeLight.intensity=.065*this.turn;
    }
    for (const f of this.falling) f.age+=dt;
    this.falling=this.falling.filter(f=>f.age<.30);
    this.rainMesh.count=this.trails.count=this.falling.length;
    this.falling.forEach(({blade,age},i)=>{
      const point=centerOf(blade.target),a=blade.index*2.39996,r=clamp(age/.25,0,1);
      const m=this.matrix;
      const drop=1-r**1.65,spread=3.45+(blade.index%4)*.40,height=4.9+(blade.index%7)*.41;
      m.position.copy(point);m.position.x+=Math.cos(a)*(.27+drop*spread);
      m.position.y+=drop*height+.55;m.position.z+=Math.sin(a)*(.27+drop*2.25);
      const dir=vec(-Math.cos(a)*spread,-height,-Math.sin(a)*2.25).normalize();
      const right=vec().crossVectors(dir,vec().copy(this.host.camera.position).sub(m.position)).normalize();
      m.quaternion.setFromRotationMatrix(this.bladeFrame.makeBasis(right,dir,vec().crossVectors(right,dir)));
      m.rotateY(.28*Math.sin(a));
      m.scale.setScalar(1.27*(age>.25?Math.max(.01,1-(age-.25)/.05):1));
      m.updateMatrix();this.rainMesh.setMatrixAt(i,m.matrix);
    });
    if (this.falling.length) this.rainMesh.instanceMatrix.needsUpdate=true;
  }
}
