import * as THREE from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {ARENA,CREATURES} from './combat.js';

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
  function kite(y0,y1,w,z,c1,c2) {
    const root=[0,y0,0],tip=[0,y1,0],l=[-w,y0+(y1-y0)*.22,0],r=[w,l[1],0];
    const mid=[0,l[1],z];
    tri(l,mid,tip,c1);tri(mid,r,tip,c2);tri(root,mid,l,c1);tri(root,r,mid,c2);
  }
  kite(.04,1,.061,.029,0xffffff,0x82c4ce);
  kite(-.025,.106,.135,.027,0xfff6c5,0xc2a66c);
  kite(-.16,.015,.025,.015,0xdae3e0,0x71938c);
  kite(-.22,-.13,.037,.014,0xffe7aa,0xcda16b);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  return g;
}
function phantom(color,opacity=1) {
  return new THREE.MeshBasicMaterial({color,vertexColors:true,side:THREE.DoubleSide,transparent:true,
    opacity,toneMapped:false,depthWrite:false});
}

function sleeveMesh() {
  const verts=[],indices=[],segments=36;
  for(let row=0;row<7;row++) for(let i=0;i<segments;i++) {
    const t=row/6,a=i/segments*Math.PI*2;
    const radius=(.068+.080*t)*(1+.065*Math.sin(a*7+t*1.7)+.036*Math.cos(a*4-t));
    verts.push(Math.cos(a)*radius,-.02-t*.47-Math.max(0,-Math.sin(a))*.024*(1-t),Math.sin(a)*radius+t*.41);
    if(row){const j=row*segments+i,k=row*segments+(i+1)%segments;indices.push(j-segments,k-segments,j,k-segments,k,j);}
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));g.setIndex(indices);g.computeVertexNormals();
  return new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:0xf0ecdf,roughness:.91,side:THREE.DoubleSide}));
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
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute([-.065,.68,0,.065,.68,0,-.11,-.22,0,.11,-.22,0,0,-1.85,0],3));
  g.setAttribute('color',new THREE.Float32BufferAttribute([1,.93,.63,.85,1,.93,.63,.85,1,.65,.13,.42,1,.65,.13,.42,1,.48,.06,0],4));
  g.setIndex([0,1,2,2,1,3,2,3,4]);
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
  constructor(host,model,handAsset) {
    this.host=host;
    this.model=model;
    this.geo=bladeGeometry();
    this.matrix=new THREE.Object3D();
    this.hands=[-1,1].map(sign=>{
      const group=new THREE.Group(),hand=clone(handAsset.scene);
      hand.scale.x=sign;
      group.add(hand);
      group.add(sleeveMesh());
      group.scale.setScalar(.88);
      group.visible=false;host.view.add(group);return group;
    });
    this.rainMesh=new THREE.InstancedMesh(this.geo,phantom(gold),100);
    this.rainMesh.count=0;this.rainMesh.frustumCulled=false;host.scene.add(this.rainMesh);
    this.trails=fallingTrail();this.trails.count=0;this.trails.frustumCulled=false;
    this.trails.instanceMatrix=this.rainMesh.instanceMatrix;host.scene.add(this.trails);
    this.glow=glowTexture();
    this.falling=[];
    this.makePortrait();
  }
  makePortrait() {
    this.portrait=new THREE.Scene();
    this.portraitActor=clone(this.model.scene);
    this.portrait.add(this.portraitActor,new THREE.HemisphereLight(0xffe9bc,0x557a78,2.1));
    const rim=new THREE.DirectionalLight(0xffe9c2,2.3);
    rim.position.set(-.5,1,1);this.portrait.add(rim);
    this.mixer=new THREE.AnimationMixer(this.portraitActor);
    this.ultimateClip=this.mixer.clipAction(this.model.animations.find(a=>a.name==='rain'));
    this.ultimateClip.setLoop(THREE.LoopOnce,1);
    this.portraitCamera=new THREE.PerspectiveCamera(26,1.7,.012,4);
    this.portraitCamera.position.set(.045,.882,.43);
    this.portraitCamera.lookAt(.032,.866,0);
    const texture=this.glow;
    this.eyes=['EyeLightL','EyeLightR'].map(name=>{
      const lid=this.portraitActor.getObjectByName(name);
      lid.material=new THREE.MeshBasicMaterial({color:0xffef9b,side:THREE.DoubleSide,toneMapped:false});
      const flare=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthWrite:false,depthTest:false,blending:THREE.AdditiveBlending,toneMapped:false}));
      flare.scale.set(.044,.022,1);this.portrait.add(flare);
      return {lid,flare};
    });
    this.target=new THREE.WebGLRenderTarget(442,260);
    this.overlay=new THREE.Scene();
    this.overlayCamera=new THREE.OrthographicCamera(-1,1,1,-1,0,2);this.overlayCamera.position.z=1;
    const material=new THREE.ShaderMaterial({
      uniforms:{portrait:{value:this.target.texture},strength:{value:0}},transparent:true,depthTest:false,depthWrite:false,
      vertexShader:'varying vec2 pt; void main(){pt=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`uniform sampler2D portrait;uniform float strength;varying vec2 pt;
        void main(){vec4 c=texture2D(portrait,pt);float edge=1.-smoothstep(.50,1.,length((pt-.5)*2.));
          gl_FragColor=vec4(c.rgb,c.a*strength*edge);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.panel=new THREE.Mesh(new THREE.PlaneGeometry(2,2),material);this.overlay.add(this.panel);
    this.portraitAge=Infinity;
  }
  reset() {
    this.falling.length=0;this.rainMesh.count=this.trails.count=0;this.portraitAge=Infinity;
    this.hands.forEach(hand=>{hand.visible=false;});
  }
  event(event) {
    const {action,enemy,type}=event;
    if (type==='blade-fall') {this.falling.push({blade:event.blade,age:0});return;}
    if (!action || !['sweep','cleave','counter','rain'].includes(action.kind)) return;
    if (type==='action') {
      if (action.kind==='rain') {
        this.portraitAge=0;this.ultimateClip.reset().play();
      } else this.stroke(action);
    } else if (type==='hit') {
      if (action.kind==='rain' && action.fallen%3!==1 && enemy.hp>0) return;
      const pos=centerOf(enemy);
      if (event.impactAt) {pos.x=event.impactAt.x;pos.z=zAt(event.impactAt.distance);}
      this.shards(pos,action.kind==='rain'?gold:jade,action.kind==='cleave'?1.6:1);
      if (action.kind==='cleave'||action.kind==='counter') this.host.ring(vec(pos.x,.08,pos.z),jade,.40,action.kind==='cleave'?3.2:1.6);
      this.host.kickback=action.kind==='rain'?.025:.083;
    }
  }
  stroke(action) {
    const {host}=this,kind=action.kind;
    const target=action.target?centerOf(action.target):vec(host.battle.eyeX,1,-4);
    const root=new THREE.Group(),mat=phantom(jade,.94);
    const count=kind==='counter'?4:3,blade=new THREE.InstancedMesh(this.geo.clone(),mat,count);
    blade.frustumCulled=false;root.add(blade);host.scene.add(root);
    const life=kind==='counter'?1:kind==='cleave'?.52:.43;
    let ribbon=null;
    if(kind!=='counter') {
      ribbon=cutRibbon(kind==='cleave');
      ribbon.position.copy(target);
      if(kind==='sweep') ribbon.position.x=host.battle.eyeX;
      root.add(ribbon);
    }
    const pose=(r,i)=>{
      const m=this.matrix,k=clamp(r-i*.065,0,1),stroke=smooth(clamp(k/.59,0,1));
      if (kind==='sweep') {
        m.position.set(host.battle.eyeX-5.7+stroke*7.4,target.y+.9-stroke*1.15,target.z+.6+i*.09);
        m.rotation.set(.12,.02,-.85-stroke*1.2);m.scale.set(.7,1,1).multiplyScalar(5.2-i*.32);
      } else if (kind==='cleave') {
        m.position.set(target.x-.15,target.y+6.4-stroke*5.05,target.z+.24+i*.13);
        m.rotation.set(-.16,.08,Math.PI-.28+.28*stroke);m.scale.setScalar(4.5-i*.34);
      } else {
        const angle=i*Math.PI*.5+k*1.5;
        m.position.set(host.battle.eyeX+Math.cos(angle)*.57,1.54+Math.sin(angle)*.38,ARENA.eyeOrigin-1.75);
        m.rotation.set(0,0,angle+.28);m.scale.setScalar(.43);
      }
      m.updateMatrix();blade.setMatrixAt(i,m.matrix);
    };
    const update=r=>{
      for(let i=0;i<count;i++)pose(r,i);
      blade.instanceMatrix.needsUpdate=true;mat.opacity=.90*(1-smooth(clamp((r-.66)/.34,0,1)));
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
    const count=12,root=new THREE.InstancedMesh(geometry,material,count);
    root.position.copy(pos);root.frustumCulled=false;this.host.scene.add(root);
    const flash=new THREE.Sprite(new THREE.SpriteMaterial({map:this.glow,color,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
    root.add(flash);
    const update=r=>{
      for(let i=0;i<count;i++) {
        const a=i*2.39996,reach=(.34+r*1.36)*scale,m=this.matrix;
        m.position.set(Math.cos(a)*reach,Math.sin(a)*reach*(.66+(i%3)*.13),Math.sin(i*1.7)*r*.6);
        m.rotation.set(0,0,a-Math.PI/2);m.scale.set(.023,.26*(1-r)+.06,.021).multiplyScalar(scale);
        m.updateMatrix();root.setMatrixAt(i,m.matrix);
      }
      root.instanceMatrix.needsUpdate=true;material.opacity=1-r;
      flash.scale.setScalar((1-r)*scale*1.9);flash.material.opacity=(1-r)**2;
    };
    update(0);this.host.effects.push({root,age:0,life:.26,update});
  }
  update(dt,tracking,motion) {
    const {battle}=this.host;
    const active=battle.status==='playing'&&battle.hero==='saint';
    this.portraitAge+=dt;
    const {action}=battle,phase=action?Math.sin(Math.PI*clamp(action.age/.52,0,1)):0;
    this.hands.forEach((hand,i)=>{
      const sign=i===0?-1:1,side=i===0?'left':'right',w=tracking?.limbs?.[side]?.hand;
      hand.visible=active&&(!motion||!!w);
      if (!hand.visible) return;
      const wide=Math.min(.54,this.host.viewCamera.aspect*.45);
      let x=sign*wide,y=-.39,z=-1.04,roll=sign*.22,pitch=.12;
      if (motion && w) {
        x+=clamp(w.x,-1.5,1.5)*.29;y=clamp(-.16-w.y*.33,-.69,.22);z-=clamp(w.depth,0,1.2)*.35;
      } else if (battle.counterUntil>battle.time) {x=sign*.21;y=-.19+sign*.10;roll=-sign*.67;}
      else if (action?.side===side) {
        if (action.kind==='sweep') {x-=sign*phase*.58;roll-=sign*phase*1.05;}
        if (action.kind==='cleave') {pitch-=.65*phase;y+=.32*Math.cos(clamp(action.age/.48,0,1)*Math.PI)*phase;}
        if (action.kind==='rain') {y+=.29;pitch=.70;roll=sign*.08;}
      }
      hand.position.lerp(vec(x,y,z),motion?1-Math.exp(-dt*20):1);
      hand.rotation.set(pitch,sign*-.23,roll);
    });
    for (const f of this.falling) f.age+=dt;
    this.falling=this.falling.filter(f=>f.age<.30);
    this.rainMesh.count=this.trails.count=this.falling.length;
    this.falling.forEach(({blade,age},i)=>{
      const point=centerOf(blade.target),a=blade.index*2.39996,r=clamp(age/.25,0,1);
      const m=this.matrix;
      m.position.copy(point);m.position.x+=Math.cos(a)*(.34+(1-r)*2.2);
      m.position.y+=(1-r*r)*(4.5+(blade.index%5)*.48)+.86;m.position.z+=Math.sin(a)*(.38+1-r);
      m.rotation.set(.12*Math.sin(a),Math.sin(a)*.55,Math.PI+.28*Math.cos(a));m.scale.setScalar(1.38*(age>.25?Math.max(.01,1-(age-.25)/.05):1));
      m.updateMatrix();this.rainMesh.setMatrixAt(i,m.matrix);
    });
    if (this.falling.length) this.rainMesh.instanceMatrix.needsUpdate=true;
    if (active&&this.portraitAge<1.35) this.mixer.update(dt);
  }
  drawPortrait() {
    if (this.portraitAge>=1.35 || this.host.battle.hero!=='saint' || this.host.battle.status!=='playing') return;
    const r=this.host.renderer;
    this.portraitActor.updateMatrixWorld(true);
    for (const {lid,flare} of this.eyes) {
      lid.skeleton.update();
      lid.localToWorld(lid.getVertexPosition(8,flare.position));
      flare.position.z+=.002;
      flare.material.opacity=.82+.15*Math.sin(this.portraitAge*8);
    }
    const alpha=r.getClearAlpha(),color=r.getClearColor(new THREE.Color());
    r.setRenderTarget(this.target);r.setClearColor(0x000000,0);r.clear();
    r.render(this.portrait,this.portraitCamera);r.setRenderTarget(null);r.setClearColor(color,alpha);
    const aspect=this.host.camera.aspect;
    const w=aspect<1?.49:.34;
    this.panel.scale.set(w,w*aspect/1.7,1);
    this.panel.position.set(-1+w,.04,0);
    this.panel.material.uniforms.strength.value=Math.min(1,this.portraitAge/.09,(1.35-this.portraitAge)/.28);
    r.render(this.overlay,this.overlayCamera);
  }
}
