import * as THREE from 'three';
import {stoneGeometry,stoneMaterial} from './rock.js';
import {ARENA,ATTACKS,CREATURES} from './combat.js';

const v=(x,y,z)=>new THREE.Vector3(x,y,z);
const up=v(0,1,0),clamp=THREE.MathUtils.clamp;
const glow=(color,opacity)=>new THREE.MeshBasicMaterial({color,transparent:true,opacity,
  side:THREE.DoubleSide,depthWrite:false,toneMapped:false});
function mesh(parent,geo,mat){
  const result=new THREE.Mesh(geo,mat);parent.add(result);return result;
}
function beamBetween(mesh,a,b){
  mesh.position.lerpVectors(a,b,.5);
  const delta=b.clone().sub(a);
  mesh.scale.y=delta.length();mesh.quaternion.setFromUnitVectors(up,delta.normalize());
}

function regentMirror(sign){
  const mirror=new THREE.Group();
  // The bright cut rim and dark inset keep the two mirror faces readable against the arena.
  const outline=new THREE.Shape();
  outline.moveTo(0,.68);outline.lineTo(.32,.26);outline.lineTo(.27,-.29);
  outline.lineTo(0,-.64);outline.lineTo(-.27,-.29);outline.lineTo(-.32,.26);outline.closePath();
  const rim=mesh(mirror,new THREE.ExtrudeGeometry(outline,{depth:.075,bevelEnabled:true,bevelSize:.042,bevelThickness:.035,bevelSegments:1}),
    new THREE.MeshStandardMaterial({color:0xbf819e,metalness:.58,roughness:.32,emissive:0x90476d,emissiveIntensity:.23}));
  const face=mesh(mirror,new THREE.ShapeGeometry(outline),new THREE.MeshStandardMaterial({
    color:0x3b2347,metalness:.46,roughness:.18,side:THREE.DoubleSide}));
  face.scale.set(.85,.86,1);face.position.z=.121;
  const inlay=glow(0xffbcdf,.9);
  for(const [a,b] of [[[0,.47],[.08,.08]],[[.08,.08],[-.09,-.14]],[[-.09,-.14],[.02,-.44]],[[.08,.08],[.20,.18]]]){
    const seam=mesh(mirror,new THREE.CylinderGeometry(.012,.008,1,4),inlay);
    beamBetween(seam,v(a[0],a[1],.13),v(b[0],b[1],.13));
  }
  rim.rotation.z=sign*.02;
  return mirror;
}

// The floor marks and the combat simulation use the same frozen X coordinates and widths.
export function enemyTell(host,enemy,attack){
  const spec=ATTACKS[attack.kind],form=spec.form, color=CREATURES[enemy.kind].color;
  const root=new THREE.Group(),rings=[],travelers=[],spines=[];
  root.name='enemy-skill-'+attack.kind;
  const ground=ARENA.eyeOrigin, z=ground-attack.fromDepth;
  const from=v(attack.fromX,CREATURES[enemy.kind].height*.60,z);
  const radius=Number.isFinite(spec.width)?spec.width:1.55;
  const edge=glow(attack.braced?0xffc26d:0xff995d,.83), fill=glow(color,.73);
  const stone=new THREE.MeshStandardMaterial({color:form==='fall'?0x826851:color,roughness:.64,
    emissive:color,emissiveIntensity:form==='fall'?.09:.20,flatShading:true});
  for(const x of attack.lanes){
    const end=v(x,1.20,ground);
    const ring=mesh(root,new THREE.RingGeometry(.93,1,48),edge);
    ring.rotation.x=-Math.PI/2;ring.position.set(x,.060,ground);ring.scale.setScalar(radius);
    const timer=mesh(root,new THREE.RingGeometry(.72,.86,48),fill);
    timer.rotation.copy(ring.rotation);timer.position.copy(ring.position);timer.scale.copy(ring.scale);rings.push(timer);
    if(['fault','rush','beam','bolt','slash','fan'].includes(form)){
      const railMat=glow(color,.37);
      const origin=v(attack.fromX,.052,z);
      for(const sign of [-1,1]){
        const rail=mesh(root,new THREE.CylinderGeometry(.017,.017,1,5),railMat);
        beamBetween(rail,origin,v(x+sign*radius,.052,ground));
      }
    }
    if(form==='fault'){
      const geo=stoneGeometry(3.3), basalt=stoneMaterial();
      const pos=geo.attributes.position;
      for(let i=0;i<pos.count;i++){
        const h=clamp((pos.getY(i)+.73)/1.48,0,1), taper=1-.96*h;
        pos.setXYZ(i,pos.getX(i)*taper+.21*h,h,pos.getZ(i)*taper-.13*h);
      }
      geo.computeVertexNormals();
      for(let i=0;i<10;i++){
        const t=(i+1)/10, spike=mesh(root,geo,basalt);
        spike.position.lerpVectors(from,end,t);spike.position.y=0;
        spike.position.x+=Math.sin(i*2.4)*.14;spike.rotation.y=i*1.8;
        spike.rotation.z=Math.sin(i*3)*.23;spines.push({spike,t});
        const splinter=mesh(root,geo,basalt);
        splinter.rotation.z=(i%2?1:-1)*.32;splinter.position.copy(spike.position);
        splinter.position.x+=(i%2?1:-1)*.37;spines.push({spike:splinter,t,small:true});
      }
    }else if(form==='slash'){
      const blade=mesh(root,new THREE.TorusGeometry(1.22,.075,5,24,Math.PI*1.35),glow(color,.83));
      travelers.push({orb:blade,end});
    }else if(form==='pincer'){
      for(const sign of [-1,1]){
        const orb=regentMirror(sign);root.add(orb);
        travelers.push({orb,origin:v(x+sign*2.55,1.54,ground-1.55),end,sign});
      }
    }else if(form==='beam'){
      const ray=mesh(root,new THREE.CylinderGeometry(.13,.19,1,9),glow(color,.85));
      beamBetween(ray,from,end);travelers.push({orb:ray,end});
    }else if(form==='wave'){
      const wave=mesh(root,new THREE.TorusGeometry(1,.027,6,64),glow(color,.88));
      wave.position.set(from.x,.14,z);wave.rotation.x=-Math.PI/2;travelers.push({orb:wave,end});
    }else if(['bolt','fan','fall','lob'].includes(form)){
      const chunk=form==='fall'||form==='lob';
      const geo=chunk?stoneGeometry(attack.aim+enemy.pattern):new THREE.OctahedronGeometry(form==='fan'?.25:.22);
      if(chunk){const r=form==='fall'?.96:.44;geo.scale(r,r,r);}
      const orb=mesh(root,geo,chunk?stoneMaterial():stone);
      const origin=form==='fall'?v(x+.18,4.4,ground-.45):from.clone();
      if(!chunk)orb.scale.set(.85,1,2.25);
      travelers.push({orb,origin,end});
    }
  }
  if(!root.children.some(node=>node.material===stone))stone.dispose();
  host.lightFX.animate(root,attack.windup+attack.travel+.12,()=>{
    root.visible=enemy.attack===attack && enemy.hp>0;
    if(!root.visible)return;
    const launch=attack.phase==='travel', t=clamp(attack.age/(launch?attack.travel:attack.windup),0,1);
    for(const ring of rings)ring.geometry.setDrawRange(0,Math.ceil((launch?1:t)*48)*6);
    for(const {spike,t:at,small} of spines){
      const growth=launch?clamp((t-at+.19)*5.3,0,1):0;
      spike.visible=growth>0;
      spike.scale.set(small?.34:.72,(small?.79:2.10)*growth,small?.37:.74);spike.position.y=-.06;
    }
    for(const {orb,origin,end,sign} of travelers){
      if(form==='wave'){orb.visible=launch;orb.scale.setScalar(Math.max(.05,t*from.distanceTo(end)));continue;}
      if(form==='slash'){
        orb.visible=launch;orb.position.set(enemy.x,1.10,ground-enemy.distance+.78);
        orb.rotation.set(1.00,attack.flank*.55,attack.flank*(t*2.9-1.6));
        orb.scale.setScalar(.60+.74*t);continue;
      }
      if(form==='beam'){
        orb.visible=true;orb.scale.x=orb.scale.z=launch?.65+t*1.6:.10+t*.13;continue;
      }
      orb.visible=launch||form==='pincer'||form==='fall'||form==='lob';
      orb.position.lerpVectors(origin,end,launch?(form==='fall'?t*t:t):0);
      if(form==='pincer')orb.position.z-=launch?Math.sin(t*Math.PI)*.80:0;
      if(form==='lob')orb.position.y+=launch?Math.sin(t*Math.PI)*2.4:t*.45;
      if(form==='fall'||form==='pincer'||form==='lob'){
        const turn=host.reducedMotion.matches?0:(launch?1+t:t);
        if(form==='pincer')orb.rotation.set(.06,sign*(.48-turn*.22),sign*(.18+turn*.23));
        else orb.rotation.set(turn*.85,turn*2,turn*.7);
        orb.scale.setScalar(launch?1:.16+.84*t);
      }else if(orb.position.distanceToSquared(end)>.00001)orb.lookAt(end);
    }
  });
}
