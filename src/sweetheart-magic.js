import * as THREE from 'three';
import {ARENA,CREATURES,MOVES} from './combat.js';
import {stoneGeometry,stoneMaterial} from './rock.js';
import {lightRibbon,revealRibbon} from './combat-light.js';

const v=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const up=v(0,1,0), tau=Math.PI*2;
const clamp=THREE.MathUtils.clamp;

function airHeight(host,enemy){
  const lift=enemy.lift,now=host.battle.time;
  return lift?1.5*clamp(Math.min((now-lift.at)/.22,(lift.end-now)/.24),0,1):0;
}
function contact(host,action,enemy){
  const p=enemy===action.target?host.impactPoint(action):
    v(enemy.x,CREATURES[enemy.kind].height*.5,ARENA.eyeOrigin-enemy.distance);
  p.y+=airHeight(host,enemy);
  return p;
}

export function pullStone(host,action,joint){
  const heel=action.kind==='candyHeel',side=action.side==='left'?-1:1,move=MOVES[action.kind];
  const seed=host.battle.time*2+side, start=host.battle.time;
  const root=new THREE.Group(),rock=new THREE.Group();
  root.name='drawn-stone';root.add(rock);
  const geo=stoneGeometry(seed),mat=stoneMaterial(),radius=heel?.34:.235;
  const core=new THREE.Mesh(geo,mat);
  core.scale.set(radius*(heel?1.3:1),radius,radius);rock.add(core);
  for(let i=0;i<3;i++){
    const chip=new THREE.Mesh(geo,mat),a=i*tau/3+seed;
    chip.position.set(Math.cos(a)*radius,.12*Math.sin(a),Math.sin(a)*radius*.76);
    chip.scale.setScalar(radius*(.33+i*.05));rock.add(chip);
  }
  const ground=v(host.battle.eyeX+side*(heel?1.21:.99),.07,ARENA.eyeOrigin-.69);
  const anchor=v(),departure=v(),aim=v(),trail=new THREE.Group(),color=move.color;
  root.add(trail);
  // Grit trails the stone briefly at its real previous positions, including during the inward pull.
  const history=[];
  for(let i=0;i<(host.reducedMotion.matches?2:5);i++){
    const chip=new THREE.Mesh(geo,mat);chip.scale.setScalar(radius*(.30-i*.043));trail.add(chip);
  }
  let flying=false;
  host.lightFX.wave(ground,up,0xd7a0cc,heel?.69:.47,.23,true);
  host.lightFX.animate(root,action.impact,t=>{
    const age=host.battle.time-start;
    if(!flying){
      joint.getWorldPosition(anchor);
      anchor.x+=side*(heel?.18:.16);anchor.y+=heel?.07:.015;anchor.z-=heel?.15:.12;
      const u=clamp(age/move.release,0,1);
      rock.position.lerpVectors(ground,anchor,1-(1-u)**1.65);
      rock.position.y+=Math.sin(Math.PI*u)*(heel?.32:.19);
      rock.scale.setScalar(.40+.60*Math.min(1,u*3));
      if(u>=1){departure.copy(rock.position);flying=true;}
    }
    if(flying){
      const f=clamp((age-move.release)/(action.impact-move.release),0,1);
      aim.copy(contact(host,action,action.target));
      rock.position.lerpVectors(departure,aim,f*(.70+.30*f));
      rock.position.y+=Math.sin(Math.PI*f)*(heel?.58:.16);
    }
    rock.rotation.set(t*(heel?4.6:2.1),side*(seed+t*3.5),t*1.5);
    if(!history.length || rock.position.distanceToSquared(history[0])>.0004){
      history.unshift(rock.position.clone());if(history.length>trail.children.length+1)history.pop();
    }
    trail.children.forEach((chip,i)=>{
      chip.position.copy(history[Math.min(history.length-1,i+1)]);
      chip.position.x+=Math.sin(i*2+seed)*.065;chip.position.y+=Math.cos(i+seed)*.047;
    });
  });
}

function shatter(host,point,color,heavy){
  const root=new THREE.Group(),geo=stoneGeometry(point.x+point.z),mat=stoneMaterial();
  root.name='stone-fragments';root.position.copy(point);
  const count=host.reducedMotion.matches?5:heavy?13:9;
  const velocities=[];
  for(let i=0;i<count;i++){
    const a=i*2.4+point.x, r=.56+.19*(i%4), chip=new THREE.Mesh(geo,mat);
    chip.scale.setScalar((heavy?.14:.10)*(1-(i%4)*.16));root.add(chip);
    velocities.push(v(Math.cos(a)*r,.47+(i%5)*.22,Math.sin(a)*r+.22));
  }
  host.lightFX.animate(root,heavy?.48:.34,t=>{
    root.children.forEach((chip,i)=>{
      chip.position.copy(velocities[i]).multiplyScalar(t*(heavy?1.8:1.24));
      chip.position.y-=1.45*t*t;chip.rotation.set(t*6+i,t*3.2,0);
    });
    root.scale.setScalar(1-Math.max(0,(t-.76)/.24)**2);
  });
  host.lightFX.bloom('star',point,{size:heavy?1.15:.78,tint:color,life:.17,aspect:1.35});
}

// A small set of tapered strokes traces the force field. Only the visible part of each curve is lit.
function stroke(host,points,color,width,life,tail=.37){
  const path=new THREE.CatmullRomCurve3(points);
  const line=lightRibbon(path,host.camera,width,color,22);
  host.lightFX.animate(line,life,t=>revealRibbon(line,Math.min(1.05,t*1.4+.035),Math.max(-.07,t*1.29-tail),1-t*.38));
}
export function castField(host,action,flyStar){
  const {kind,target}=action, color=MOVES[kind].color;
  const floor=v(target.x,.09,ARENA.eyeOrigin-target.distance),center=contact(host,action,target);
  const reduced=host.reducedMotion.matches;
  if(kind==='lift'){
    for(let i=0;i<(reduced?1:2);i++){
      const points=Array.from({length:11},(_,n)=>{
        const t=n/10,a=i*Math.PI+t*tau*.84, r=1.08-t*.58;
        return floor.clone().add(v(r*Math.cos(a),.03+t*(center.y+1.35),r*Math.sin(a)));
      });
      stroke(host,points,color,.11,.52);
    }
  }else if(kind==='push'){
    const dir=action.direction;
    for(let i=0;i<(reduced?1:3);i++){
      const points=[[-1.8,-.30,.3],[-.64,.08,.5],[.38,.40,.26],[1.95,.17,-.1]].map(([x,y,z])=>
        center.clone().add(v(x*dir,y+i*.18,z-i*.25)));
      stroke(host,points,color,i===1?.22:.12,.39);
    }
  }else if(kind==='gather'){
    for(let i=0;i<(reduced?2:4);i++){
      const points=Array.from({length:12},(_,n)=>{
        const t=n/11,a=i*tau/4+t*2.85,r=3.05*(1-t)+.12;
        return floor.clone().add(v(Math.cos(a)*r,.16+.68*t+Math.sin(t*Math.PI)*.24,Math.sin(a)*r));
      });
      stroke(host,points,color,.14,.42,.55);
    }
  }else if(kind==='starfall'){
    const size=.36+.13*action.cores;
    host.lightFX.wave(floor,up,0xfcc7a8,1.65+.48*action.cores,action.impact,true);
    for(let i=0;i<action.cores;i++){
      const dx=(i-(action.cores-1)/2)*1.65;
      const top=center.clone().add(v(dx+.35,3.2+i*.50,-.65));
      const end=center.clone().add(v(dx*.25,0,0));
      flyStar(top,end,size,[0xffafd1,0xffcd87,0xe5acff][i],action.impact);
      stroke(host,[top,top.clone().lerp(end,.48).add(v(.13,.24,0)),end],color,.14,action.impact+.07,.50);
    }
  }
}

export function witchHit(host,event){
  const {action,enemy,critical}=event,{kind}=action,move=MOVES[kind];
  const point=contact(host,action,enemy),floor=v(enemy.x,.08,ARENA.eyeOrigin-enemy.distance);
  const actor=host.actors.get(enemy.id),heavy=kind==='candyHeel'||kind==='starfall';
  if(actor)actor.reaction={at:host.battle.time,power:(heavy?1.30:.74)*(critical?1.2:1),
    side:action.direction??(action.side==='left'?-1:1),kind};
  if(move.basic)shatter(host,point,move.color,heavy);
  else host.lightFX.bloom('star',point,{tint:move.color,size:heavy?2+action.cores*.5:1.15,life:.30,rise:.13});
  if(kind==='push')host.lightFX.wave(point,v(action.direction,.18,.35).normalize(),move.color,1.5,.30);
  if(kind==='starfall' && enemy===action.target){
    shatter(host,floor,move.color,true);
    host.lightFX.wave(floor,up,move.color,2.4+action.cores,.48,true);
  }
}
