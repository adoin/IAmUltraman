import * as THREE from 'three';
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
  const root=new THREE.Group(),outer=colored(color,.65),core=colored(0xf3faff);
  const delta=to.clone().sub(from),across=v().crossVectors(delta,axis).normalize();
  const points=[from];
  for(let i=1;i<6;i++){
    const p=from.clone().lerp(to,i/6),envelope=Math.sin(i*Math.PI/6);
    if(lightning){
      p.addScaledVector(across,(i%2?1:-1)*envelope*Math.min(.35,delta.length()*.09));
      p.y+=Math.sin(i*4.7)*envelope*.21;
    }else{
      p.y+=envelope*.16;
    }
    points.push(p);
  }
  points.push(to);
  const path=new THREE.CurvePath();
  for(let i=1;i<points.length;i++)path.add(new THREE.LineCurve3(points[i-1],points[i]));
  if(path.getLength()<.015){outer.dispose();core.dispose();return;}
  root.add(new THREE.Mesh(new THREE.TubeGeometry(path,30,lightning?.065:.092,5,false),outer),
    new THREE.Mesh(new THREE.TubeGeometry(path,30,lightning?.023:.036,5,false),core));
  animate(host,root,life,t=>{core.opacity=(1-t)**2;outer.opacity=.65*(1-t);});
}

function shock(host,point,normal,color,radius,life) {
  const root=new THREE.Group(),mat=colored(color),rim=colored(0xfff6df,.85);
  const outer=new THREE.Mesh(new THREE.RingGeometry(.87,1,44),mat);
  const inner=new THREE.Mesh(new THREE.RingGeometry(.68,.704,44),rim);
  root.position.copy(point);root.quaternion.setFromUnitVectors(v(0,0,1),normal);
  root.add(outer,inner);
  const scale=host.reducedMotion.matches?.75:1;
  animate(host,root,life,t=>{
    root.scale.setScalar(radius*scale*(.09+.91*(1-(1-t)**2)));
    mat.opacity=.77*scale*(1-t)**1.6;rim.opacity=scale*(1-t)**2;
  });
}

function eject(host,point,color,power,kind) {
  const count=host.reducedMotion.matches?7:kind==='burst'?25:15;
  const mat=colored(0xffffff),pieces=new THREE.InstancedMesh(new THREE.OctahedronGeometry(1),mat,count);
  const temp=new THREE.Object3D(),direction=[];
  for(let i=0;i<count;i++){
    const a=i*2.39996;
    direction.push(v(Math.cos(a),Math.sin(a)*.86,Math.sin(i*1.9)*.48+.2).normalize());
    pieces.setColorAt(i,new THREE.Color(i%4===0?0xffffff:color));
  }
  pieces.frustumCulled=false;pieces.position.copy(point);
  animate(host,pieces,kind==='burst'?.45:.31,t=>{
    direction.forEach((d,i)=>{
      const travel=(.12+1.85*t-t*t*.65)*power*(.73+i%4*.16);
      temp.position.copy(d).multiplyScalar(travel);temp.position.y-=.55*t*t;
      temp.quaternion.setFromUnitVectors(axis,d);
      temp.scale.set(.033,(.26+.04*(i%3))*(1-t)+.035,.027).multiplyScalar(power);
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
  const end=host.impactPoint(action);
  const incoming=end.clone().sub(start).normalize();
  shock(host,start,incoming,move.color,kind==='lance'?.42:.29,.18);
  animate(host,root,move.impact-move.release,t=>{
    // Follow the selected moving creature all the way to the registered contact.
    if(action.target?.hp>0)end.copy(host.impactPoint(action));
    root.position.lerpVectors(start,end,t);
    if(kind==='burst')root.position.y+=Math.sin(Math.PI*t)*1.25;
    root.quaternion.setFromUnitVectors(v(0,0,1),end.clone().sub(start).normalize());
    root.rotateZ(t*(kind==='burst'?3.5:2));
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
    arc(host,start,point,color,kind==='kick'?.16:.12);
    shock(host,point,direction,color,power,.27);
  }else if(kind==='lance'){
    const exit=point.clone().addScaledVector(direction,1.85);
    arc(host,point,exit,color,.18);
    shock(host,point,direction,color,.94,.23);
  }else if(kind==='burst'){
    if(primary) {
      const floor=v(at.x,.055,ARENA.eyeOrigin-at.distance);
      const material=colored(0xff8a41,.32);
      const shell=new THREE.Mesh(new THREE.IcosahedronGeometry(1,1),material);
      shell.position.copy(point);
      animate(host,shell,.24,t=>{
        shell.scale.setScalar(.14+1.2*Math.sin(t*Math.PI/2));
        material.opacity=.43*(1-t)**2;
      });
      shock(host,floor,axis,color,MOVES.burst.radius,.49);
      shock(host,point,host.camera.getWorldDirection(v()),0xffcf82,1.45,.34);
    }
  }else if(kind==='chain'){
    const from=primary?start:host.impactPoint(action);
    arc(host,from,point,color,.24,true);
  }else{
    shock(host,point,direction,color,1.28,.32);
    shock(host,point.clone().addScaledVector(direction,.33),direction,0xc2ffeb,.92,.25);
  }
  eject(host,point,critical?0xffda7a:color,power*(primary?1:.72),kind);
}
