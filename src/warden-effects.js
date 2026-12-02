import * as THREE from 'three';
import {lightRibbon,revealRibbon} from './combat-light.js';
import {ARENA,CREATURES,MOVES} from './combat.js';

const v=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const axis=v(0,1,0);
const strength={punch:.64,kick:1.12,pulse:.82,lance:1.14,burst:1.5,chain:.72};
const colored=(color,opacity=1)=>new THREE.MeshBasicMaterial({
  color,transparent:true,opacity,depthWrite:false,toneMapped:false,side:THREE.DoubleSide,
});

function animate(host,root,life,update) {
  host.scene.add(root);
  update(0);
  host.effects.push({root,life,age:0,update});
}

function beam(root,from,to,radius,material) {
  const delta=to.clone().sub(from);
  const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radius*.62,radius,delta.length(),6),material);
  mesh.position.copy(from).lerp(to,.5);
  mesh.quaternion.setFromUnitVectors(axis,delta.normalize());
  root.add(mesh);
  return mesh;
}

function arc(host,from,to,color,life,lightning=false) {
  const delta=to.clone().sub(from),length=delta.length();
  if(length<.02)return;
  const root=new THREE.Group(),across=v().crossVectors(delta,axis).normalize();
  const points=[from],segments=lightning?14:7;
  for(let i=1;i<segments;i++){
    const t=i/segments, p=from.clone().lerp(to,t), envelope=Math.sin(t*Math.PI);
    if(lightning){
      p.addScaledVector(across,Math.sin(i*7.9+.7)*envelope*Math.min(.24,length*.075));
      p.y+=Math.cos(i*4.1)*envelope*.18;
    }else p.y+=envelope*.12;
    points.push(p);
  }
  points.push(to);
  const curve=new THREE.CatmullRomCurve3(points,false,'catmullrom',lightning?.04:.4);
  const ribbons=[lightRibbon(curve,host.camera,lightning?.09:.13,color,lightning?56:24)];
  if(lightning){
    for(const i of [4,9]){
      const stem=points[i];
      const fork=stem.clone().lerp(points[i+3],.85).addScaledVector(across,(i===4?1:-1)*.48);
      const mid=stem.clone().lerp(fork,.5);mid.y+=.14;
      ribbons.push(lightRibbon(new THREE.QuadraticBezierCurve3(stem,mid,fork),host.camera,.044,color,12));
    }
  }
  root.add(...ribbons);
  animate(host,root,life,t=>ribbons.forEach(r=>revealRibbon(r,Math.min(1.05,.55+3*t),-.04+t*.25,1-t*t)));
}


function eject(host,point,color,power,kind) {
  const count=host.reducedMotion.matches?5:kind==='burst'?18:10;
  const mat=colored(0xffffff),pieces=new THREE.InstancedMesh(new THREE.OctahedronGeometry(1),mat,count);
  const temp=new THREE.Object3D(),direction=[];
  for(let i=0;i<count;i++){
    const a=i*2.39996;
    direction.push(v(Math.cos(a)*(.6+.4*Math.sin(i*1.3)),Math.sin(a)*.78+.18,Math.cos(i*2.1)*.6+.18).normalize());
    pieces.setColorAt(i,new THREE.Color(i%4===0?0xffffff:color));
  }
  pieces.frustumCulled=false;pieces.position.copy(point);
  animate(host,pieces,kind==='burst'?.45:.31,t=>{
    direction.forEach((d,i)=>{
      const travel=(.12+1.85*t-t*t*.65)*power*(.73+i%4*.16);
      temp.position.copy(d).multiplyScalar(travel);temp.position.y-=.55*t*t;
      temp.quaternion.setFromUnitVectors(axis,d);
      temp.scale.set(.013+(i%4)*.004,(.11+.034*(i%5))*(1-t)+.015,.016).multiplyScalar(power);
      temp.updateMatrix();pieces.setMatrixAt(i,temp.matrix);
    });
    pieces.instanceMatrix.needsUpdate=true;mat.opacity=1-t*t;
  });
}

export function wardenLaunch(host,action) {
  const move=MOVES[action.kind],kind=action.kind;
  const start=host.warden.strikeOrigin('punch',action.side);
  const root=new THREE.Group(),mat=colored(move.color),white=colored(0xfbffff),halo=colored(move.color,.32);
  const core=new THREE.Mesh(new THREE.OctahedronGeometry(1),white);
  core.scale.set(.11,.11,kind==='lance'?.95:.24);root.add(core);
  const shell=new THREE.Mesh(new THREE.IcosahedronGeometry(1,1),halo);
  shell.scale.set(kind==='burst'?.36:.18,kind==='burst'?.36:.18,kind==='lance'?.96:.38);root.add(shell);
  if(kind==='lance'){
    beam(root,v(0,0,-1.15),v(0,0,.9),.095,mat);
  }else {
    for(const z of [-.28,0]){
      const rim=new THREE.Mesh(new THREE.TorusGeometry(kind==='burst'?.37:.24,.026,5,kind==='chain'?6:28),mat);
      rim.position.z=z;
      if(kind==='burst')rim.rotation.y=z===0?.85:-.85;
      root.add(rim);
    }
  }
  const painted=host.lightFX.sprite(kind==='burst'?'thermal':'ion',kind==='chain'?0xeabaff:0xffffff);
  painted.scale.setScalar(kind==='burst'?1.55:kind==='lance'?.75:.97);
  root.add(painted);
  const end=host.impactPoint(action);
  const incoming=end.clone().sub(start).normalize();
  host.lightFX.wave(start,incoming,move.color,kind==='lance'?.46:.34,.18,true);
  host.lightFX.bloom('ion',start,{size:.78,life:.16,tint:move.color});
  animate(host,root,move.impact-move.release,t=>{
    // Follow the selected moving creature all the way to the registered contact.
    if(action.target?.hp>0)end.copy(host.impactPoint(action));
    root.position.lerpVectors(start,end,t);
    if(kind==='burst')root.position.y+=Math.sin(Math.PI*t)*1.25;
    root.quaternion.setFromUnitVectors(v(0,0,1),end.clone().sub(start).normalize());
    root.rotateZ(t*(kind==='burst'?3.5:2));
    painted.material.rotation=t*(kind==='chain'?2.4:.8);
  });
}

export function wardenHit(host,event) {
  const {action,enemy,critical}=event,kind=action.kind;
  const primary=enemy===action.target;
  const contact=primary?action.contact:null;
  const at=event.impactAt??enemy;
  const point=v(at.x+(contact?.x??0),contact?.y??CREATURES[enemy.kind].height*.53,
    ARENA.eyeOrigin-at.distance+(contact?.z??CREATURES[enemy.kind].height*.18));
  const start=host.warden.strikeOrigin(kind,action.side);
  const direction=point.clone().sub(start).normalize();
  const power=strength[kind]*(critical?1.24:1);
  const color=MOVES[kind].color??(kind==='kick'?0xffb76c:0xffdf9e);
  const actor=host.actors.get(enemy.id);
  if(actor)actor.reaction={at:host.battle.time,power,side:action.side==='left'?-1:1,kind};

  if(kind==='kick'||kind==='punch'){
    host.lightFX.bloom('star',point,{size:kind==='kick'?1.6:1.12,life:.16,angle:kind==='kick'?.72:-.24});
    arc(host,start,point,color,kind==='kick'?.16:.12);
    host.lightFX.wave(point,direction,color,power,.27);
  }else if(kind==='lance'){
    host.lightFX.bloom('star',point,{size:1.4,aspect:1.65,tint:0xbccfff,life:.19});
    const exit=point.clone().addScaledVector(direction,1.85);
    arc(host,point,exit,color,.18);
    host.lightFX.wave(point,direction,color,.94,.23);
  }else if(kind==='burst'){
    if(primary) {
      const floor=v(at.x,.055,ARENA.eyeOrigin-at.distance);
      host.lightFX.bloom('thermal',point,{size:3.45,life:.53,rise:.38,turn:-.48});
      host.lightFX.bloom('star',point,{size:2.8,aspect:1.45,life:.17,angle:.34});
      host.lightFX.wave(floor,axis,color,MOVES.burst.radius,.49);
      host.lightFX.wave(point,host.camera.getWorldDirection(v()),0xffcf82,1.45,.34);
    }
  }else if(kind==='chain'){
    host.lightFX.bloom('ion',point,{size:primary?1.65:1.16,life:.28,tint:0xdba7ff});
    const from=primary?start:host.impactPoint(action);
    arc(host,from,point,color,.24,true);
  }else{
    host.lightFX.bloom('ion',point,{size:2.0,life:.33,turn:.85});
    host.lightFX.wave(point,direction,color,1.28,.32,true);
    host.lightFX.wave(point.clone().addScaledVector(direction,.33),direction,0xc2ffeb,.92,.25);
  }
  eject(host,point,critical?0xffda7a:color,power*(primary?1:.72),kind);
}
