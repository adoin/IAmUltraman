import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {ARENA,CREATURES,MOVES} from './combat.js';
import {limitAim,resolveAttackTarget} from './targeting.js';
import {DROP_COLORS} from './progression.js';
import {Warden} from './warden.js';
import {wardenLaunch,wardenHit} from './warden-effects.js';
import {SwordArt} from './sword-art.js';

const v = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z);
const random = i => ((Math.sin(i*78.233)*43758.5453)%1+1)%1;
const standard = (color,roughness=.72,metalness=.18) => new THREE.MeshStandardMaterial({color,roughness,metalness});
const lightMaterial = color => new THREE.MeshBasicMaterial({color,toneMapped:false});
const modelURL = name => new URL('../public/models/creatures/'+name+'.glb',import.meta.url).href;
const worldZ = depth => ARENA.eyeOrigin-depth;

export class BattleScene {
  constructor(canvas,battle) {
    this.battle = battle;
    this.canvas = canvas;
    this.clock = 0;
    this.models = new Map();
    this.actors = new Map();
    this.hitRay = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.selection = null;
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    this.effects = [];
    this.kickback = 0;
    this.source = null;
    this.renderer = new THREE.WebGLRenderer({canvas,antialias:true,alpha:false});
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.13;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x192b2b);
    this.scene.fog = new THREE.FogExp2(0x263b36,.027);
    this.camera = new THREE.PerspectiveCamera(61,1,.04,120);
    this.camera.position.set(0,1.8,1.6);
    this.camera.lookAt(0,1.32,-6);
    this.scene.add(this.camera);
    this.makeArena();
    this.warden=null;
    this.playerShadow=this.mesh(new THREE.CircleGeometry(.48,30),new THREE.MeshBasicMaterial({
      color:0x111c19,transparent:true,opacity:.34,depthWrite:false}),this.scene);
    this.playerShadow.rotation.x=-Math.PI/2;
    this.resize = new ResizeObserver(() => this.resizeViewport());
    this.resize.observe(canvas);
    this.resizeViewport();
  }

  resizeViewport() {
    const {clientWidth:width,clientHeight:height} = this.canvas;
    if (!width || !height) return;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));
    this.renderer.setSize(width,height,false);
    const aspect = width/height;
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 1 ? 67 : 61;
    this.camera.updateProjectionMatrix();
  }

  mesh(geometry,material,parent,x=0,y=0,z=0) {
    const mesh = new THREE.Mesh(geometry,material);
    mesh.position.set(x,y,z);
    parent.add(mesh);
    return mesh;
  }

  box(x,y,z,material,parent,px,py,pz) {
    return this.mesh(new THREE.BoxGeometry(x,y,z),material,parent,px,py,pz);
  }

  makeArena() {
    const scene = this.scene;
    scene.add(new THREE.HemisphereLight(0xf8deb5,0x3c6363,2.25));
    const sun = new THREE.DirectionalLight(0xffd5a0,2.7);
    sun.position.set(-5,11,-15);
    scene.add(sun);
    const front = new THREE.DirectionalLight(0xa2e6df,1.3);
    front.position.set(3,5,8);
    scene.add(front);

    const floor = standard(0x2a3535), trim = standard(0x223235,.65,.55);
    const wall = standard(0x394945,.83,.28), rusty = standard(0x605243);
    const black = standard(0x16221f,.82,.32);
    const gold = lightMaterial(0xcaa269), teal = lightMaterial(0x8acdb2);
    this.box(88,.25,140,floor,scene,0,-.17,-31);

    for (let i=0;i<31;i++) {
      const z = 7-i*2.6;
      this.box(13,.028,.035,black,scene,0,.01,z);
      for (const side of [-1,1]) {
        const x = side*7.1;
        this.box(.53,.17,2.4,trim,scene,x,.09,z);
        this.box(.18,.05,.63,i%2?gold:teal,scene,x,.19,z);
        if (i%3===0) {
          const h = 5+random(i+side)*7;
          const column = this.box(1.75,h,2.35,wall,scene,side*10,h/2-.12,z);
          column.rotation.z = side*.12;
          this.box(1.9,.22,2.43,rusty,scene,side*10,h*.73,z);
          this.box(.085,h*.45,.05,teal,scene,side*9.06,h*.53,z+1.19);
        }
        if (i%2===1) this.box(2.8,.83,2.4,trim,scene,x+side*1.8,.41,z);
      }
    }
    for (let i=0;i<29;i++) {
      const side = i%2?1:-1;
      const h = 8+random(i+140)*16;
      this.box(4+random(i)*6,h,5+random(i+20)*7,i%3?trim:wall,scene,
        side*(15+random(i+300)*24),h/2,-i*2.4-5);
    }
    for (let i=0;i<4;i++) {
      const span = 27-i*4;
      const z = -38-i*2.6;
      this.box(1.15,13,1.4,rusty,scene,-span/2,6.5,z);
      this.box(1.15,13,1.4,rusty,scene,span/2,6.5,z);
      this.box(span+1.1,.74,1.62,rusty,scene,0,13,z);
      this.box(span,.08,.081,gold,scene,0,12.59,z+.84);
    }
    this.batchArenaBoxes();
    const focusMaterial = new THREE.MeshBasicMaterial({
      color:0xa4e6cb,side:THREE.DoubleSide,transparent:true,opacity:.43,depthWrite:false,
    });
    this.focusRing = this.mesh(new THREE.RingGeometry(.66,.691,36),focusMaterial,scene);
    this.focusRing.rotation.x = -Math.PI/2;
    this.focusRing.visible = false;
    const rift = this.mesh(new THREE.TorusGeometry(6.1,.15,8,80),lightMaterial(0xaedcc2),scene,0,10,-49);
    rift.scale.set(.76,1,1);
    const innerRift = this.mesh(new THREE.TorusGeometry(5.5,.038,8,70),gold,scene,0,10,-48.9);
    innerRift.scale.copy(rift.scale);
    const backing = this.mesh(new THREE.CircleGeometry(4.95,64),new THREE.MeshBasicMaterial({
      color:0x7ac6af,transparent:true,opacity:.14,depthWrite:false,
    }),scene,0,10,-50);
    backing.scale.copy(rift.scale);
    const coordinates = [];
    for (let i=0;i<210;i++) coordinates.push((random(i+26)-.5)*59,random(i+53)*17,(random(i+77)-1)*63);
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position',new THREE.Float32BufferAttribute(coordinates,3));
    this.dust = new THREE.Points(dustGeo,new THREE.PointsMaterial({
      color:0xf3cf9f,size:.065,transparent:true,opacity:.65,depthWrite:false,
    }));
    scene.add(this.dust);
  }

  batchArenaBoxes() {
    const groups = new Map();
    for (const part of this.scene.children) {
      if (part.geometry?.type!=='BoxGeometry') continue;
      if (!groups.has(part.material)) groups.set(part.material,[]);
      groups.get(part.material).push(part);
    }
    const cube = new THREE.BoxGeometry(1,1,1);
    const transform = new THREE.Matrix4();
    for (const [material,parts] of groups) {
      const batch = new THREE.InstancedMesh(cube,material,parts.length);
      parts.forEach((part,index) => {
        const {width,height,depth} = part.geometry.parameters;
        transform.compose(part.position,part.quaternion,v(width,height,depth));
        batch.setMatrixAt(index,transform);
        part.geometry.dispose();
        this.scene.remove(part);
      });
      this.scene.add(batch);
    }
  }

  async loadAssets() {
    const loader = new GLTFLoader();
    const saint=loader.loadAsync(new URL('../public/models/heroes/sword-saint.glb',import.meta.url).href);
    const mech=loader.loadAsync(new URL('../public/models/heroes/warden.glb',import.meta.url).href);
    const [heroAsset,wardenAsset]=await Promise.all([saint,mech,Promise.all(Object.keys(CREATURES).map(async kind => {
      const asset = await loader.loadAsync(modelURL(kind));
      asset.hitBounds = new THREE.Box3().setFromObject(asset.scene);
      this.models.set(kind,asset);
    }))]);
    this.sword=new SwordArt(this,heroAsset);
    this.warden=new Warden(this,wardenAsset);
    this.showDemo();
  }

  selectHero() {
    if (!this.sword || this.battle.status!=='ready') return;
    if (this.demo) {
      this.scene.remove(this.demo.display);
      this.demo.mixer.stopAllAction();
      this.demo=null;
    }
    this.showDemo();
  }

  showDemo() {
    if (this.demo) return;
    const saint=this.battle.hero==='saint';
    const model = saint?this.sword.model:this.warden.model;
    const display = clone(model.scene);
    display.scale.setScalar(3.6);
    display.position.set(1.15,saint?.28:0,-4.5);
    display.rotation.y=saint?0:Math.PI-.32;
    if (saint) for (const name of ['EyeLightL','EyeLightR']) display.getObjectByName(name).visible=false;
    const mixer = new THREE.AnimationMixer(display);
    if(saint)mixer.clipAction(model.animations.find(clip=>clip.name==='float')).play();
    this.scene.add(display);
    this.demo = {display,mixer};
  }

  syncEnemies() {
    const liveIds = new Set(this.battle.enemies.map(enemy => enemy.id));
    for (const [id,actor] of this.actors) {
      if (liveIds.has(id)) continue;
      this.scene.remove(actor.root,actor.marker,actor.shadow);
      actor.mixer.stopAllAction();
      for (const overlay of [actor.marker,actor.shadow]) {
        overlay.geometry.dispose();
        overlay.material.dispose();
      }
      this.actors.delete(id);
    }
    if (!this.battle.enemies.length && this.battle.status==='ready') this.showDemo();
    if (this.battle.enemies.length && this.demo) {
      this.scene.remove(this.demo.display);
      this.demo.mixer.stopAllAction();
      this.demo = null;
    }
    for (const enemy of this.battle.enemies) {
      if (this.actors.has(enemy.id)) continue;
      const source = this.models.get(enemy.kind);
      if (!source) continue;
      const spec = CREATURES[enemy.kind];
      const visual = clone(source.scene);
      const root = new THREE.Group();
      root.add(visual);
      root.scale.setScalar(spec.height);
      const mixer = new THREE.AnimationMixer(visual);
      const marker = this.mesh(new THREE.RingGeometry(.83,.89,36),new THREE.MeshBasicMaterial({
        color:0xffb076,side:THREE.DoubleSide,transparent:true,opacity:0,depthWrite:false,
      }),this.scene);
      const shadow = this.mesh(new THREE.CircleGeometry(.92,26),new THREE.MeshBasicMaterial({
        color:0x10191a,transparent:true,opacity:.46,depthWrite:false,
      }),this.scene);
      marker.rotation.x = shadow.rotation.x = -Math.PI/2;
      this.scene.add(root);
      this.actors.set(enemy.id,{root,visual,mixer,marker,shadow,source,current:null,clip:'',distance:enemy.distance});
    }
  }

  animateEnemy(enemy,dt) {
    const actor = this.actors.get(enemy.id);
    if (!actor) return;
    const {root,mixer,shadow,marker} = actor;
    const time = this.battle.time;
    const elapsed = time-(enemy.deadAt ?? time);
    root.scale.setScalar(CREATURES[enemy.kind].height*(this.battle.training?.8:1));
    root.position.set(enemy.x,enemy.hp ? 0 : -Math.min(.47,elapsed*.49),worldZ(enemy.distance));
    const angle = Math.atan2(this.battle.player.x-enemy.x,enemy.distance);
    root.rotation.y = angle;
    root.visible = enemy.hp > 0 || elapsed<.85;
    shadow.position.set(root.position.x,.026,root.position.z);
    shadow.visible = root.visible;
    shadow.scale.setScalar(CREATURES[enemy.kind].height*.31);
    marker.position.set(root.position.x,.033,root.position.z);
    marker.material.opacity = enemy.attack?.phase === 'windup' ? .39 + .32*Math.sin(enemy.attack.age*15)**2 : 0;
    marker.scale.setScalar(1+(enemy.attack?.age??0)*.4);
    const pose = enemy.hp <= 0 ? 'fall' : enemy.attack ? 'attack' :
      enemy.staggerUntil>time ? 'stagger' : Math.abs(enemy.distance-actor.distance)>.001 ? 'advance' : 'idle';
    if (actor.clip !== pose) {
      const animation = actor.source.animations.find(clip => clip.name===pose);
      if (animation) {
        const next = mixer.clipAction(animation);
        next.reset();
        next.setLoop(['fall','attack','stagger'].includes(pose)?THREE.LoopOnce:THREE.LoopRepeat,Infinity);
        next.clampWhenFinished = pose==='fall' || pose==='attack';
        if (pose==='attack') next.setDuration(enemy.attack.windup+enemy.attack.travel);
        actor.current?.fadeOut(.12);
        next.fadeIn(.12).play();
        actor.current = next;
        actor.clip = pose;
      }
    }
    actor.distance = enemy.distance;
    // Recoil the visible body without moving the bounds used to aim the next hit.
    const hit=actor.reaction,age=hit?time-hit.at:Infinity;
    const heavy=hit?.kind==='kick'||hit?.kind==='burst';
    const hold=heavy ? .064 : .042;
    const force=hit && age<.33 ? hit.power*Math.min(1,age/.032+.25)*
      Math.exp(-Math.max(0,age-hold)*11.5)*(this.reducedMotion.matches?.28:1) : 0;
    actor.visual.position.z=-force*.135;
    actor.visual.rotation.x=-force*.13;
    actor.visual.rotation.z=force*(hit?.side??0)*.085;
    if(age>=hold || !enemy.hp)mixer.update(dt);
    if(age>=.33)actor.reaction=null;
  }

  aimAt(point,tolerance=0,{kind,forgiving=false,controls=false}={}) {
    this.camera.updateMatrixWorld();
    this.hitRay.setFromCamera(this.ndc.set(point.x*2-1,1-point.y*2),this.camera);
    const candidates = [];
    for (const enemy of this.battle.enemies) {
      const actor = this.actors.get(enemy.id);
      if (!actor || enemy.hp<=0) continue;
      actor.root.updateMatrixWorld();
      const box = actor.source.hitBounds.clone().applyMatrix4(actor.root.matrixWorld);
      const center = box.getCenter(v());
      if (center.z>=this.camera.position.z) continue;
      const {min,max} = box;
      const bounds = {left:Infinity,top:Infinity,right:-Infinity,bottom:-Infinity};
      for (const x of [min.x,max.x]) for (const y of [min.y,max.y]) for (const z of [min.z,max.z]) {
        const projected = v(x,y,z).project(this.camera);
        const px = .5+projected.x*.5, py = .5-projected.y*.5;
        bounds.left = Math.min(bounds.left,px);
        bounds.right = Math.max(bounds.right,px);
        bounds.top = Math.min(bounds.top,py);
        bounds.bottom = Math.max(bounds.bottom,py);
      }
      if (bounds.left>1 || bounds.right<0 || bounds.top>1 || bounds.bottom<0) continue;
      const contact = this.hitRay.ray.intersectBox(box,v());
      const depth = this.camera.position.distanceTo(contact??center);
      if (CREATURES[enemy.kind].height<1.7 && this.battle.rangeTo(enemy)<4.8) bounds.top -= .10;
      const near=box.clampPoint(v(this.battle.player.x,center.y,ARENA.eyeOrigin),v());
      const surfaceRange=Math.hypot(near.x-this.battle.player.x,near.z-ARENA.eyeOrigin);
      candidates.push({enemy,bounds,box,center,contact,depth,near,surfaceRange,centerRange:this.battle.rangeTo(enemy)});
    }
    const melee=kind==='punch'||kind==='kick';
    const reach=MOVES[kind]?.reach??Infinity;
    const {match,automatic}=resolveAttackTarget(point,candidates,tolerance,{forgiving,controls,preferred:this.lastAimed,
      reach,melee,closeReach:MOVES.kick.reach});
    if (!match) return {target:null,point,contact:null};
    const assistRay = new THREE.Ray(this.camera.position,match.center.clone().sub(this.camera.position).normalize());
    let hit = match.contact??assistRay.intersectBox(match.box,v())??match.center;
    if (forgiving && melee && match.surfaceRange<=reach &&
        Math.hypot(hit.x-this.battle.player.x,hit.z-ARENA.eyeOrigin)>reach) hit=match.near;
    const {enemy} = match;
    let landing=point;
    if (automatic || !match.contact || hit===match.near) {
      const projected=hit.clone().project(this.camera);
      landing={x:limitAim(.5+projected.x*.5),y:limitAim(.5-projected.y*.5)};
    }
    return {target:enemy,point:landing,automatic,contact:{x:hit.x-enemy.x,y:hit.y,z:hit.z-worldZ(enemy.distance)}};
  }

  impactPoint(action) {
    const {target,contact,point} = action;
    if (target) return v(target.x+(contact?.x??0),contact?.y??CREATURES[target.kind].height*.55,
      worldZ(target.distance)+(contact?.z??0));
    const screen = point??{x:.5,y:.5};
    this.hitRay.setFromCamera(this.ndc.set(screen.x*2-1,1-screen.y*2),this.camera);
    return this.hitRay.ray.at(Math.min(14,MOVES[action.kind].reach),v());
  }

  event(event) {
    const {action,enemy,attack,type,item} = event;
    if (type==='wave' && event.wave===1) {
      this.sword?.reset();
      for(const actor of this.actors.values())actor.reaction=null;
      for (const effect of this.effects) effect.age=effect.life;
    }
    if (type==='wave') this.lastAimed=null;
    if (action && MOVES[action.kind]?.sword) {
      this.sword?.event(event);
      return;
    }
    if (type==='drop') {
      this.dropEffect(item);
    } else if (type==='burn') {
      this.spark(v(enemy.x,CREATURES[enemy.kind].height*.47,worldZ(enemy.distance)+.15),0xff7941,6);
    } else if (type==='launch') {
      wardenLaunch(this,action);
      this.kickback = .034;
    } else if (type==='enemy-launch' && attack.kind==='shot') {
      const creature = CREATURES[enemy.kind];
      this.projectile(v(enemy.x,creature.height*.62,worldZ(enemy.distance)),
        v(attack.aim,1.48,ARENA.eyeOrigin+.1),creature.color,attack.travel);
    } else if (type==='enemy-launch' && attack.kind==='surge') {
      this.ring(v(enemy.x,.06,worldZ(enemy.distance)),0xff8f71,attack.travel,this.battle.rangeTo(enemy)+1);
    } else if (type==='hit') {
      wardenHit(this,event);
      this.kickback = action.kind==='kick'?.09:.055;
    } else if (type==='defense' && event.outcome==='damage') {
      this.kickback = .10;
    } else if (type==='defense' && event.outcome==='ward-block') {
      this.ring(v(this.battle.eyeX,.08,ARENA.eyeOrigin),DROP_COLORS.ward,.4,2);
    }
  }

  projectile(start,end,color,life) {
    const root=new THREE.Group();
    this.scene.add(root);
    const core=this.mesh(new THREE.IcosahedronGeometry(.12,1),lightMaterial(color),root);
    core.scale.z=1.7;
    const halo=this.mesh(new THREE.SphereGeometry(.29,10,8),
      new THREE.MeshBasicMaterial({color,transparent:true,opacity:.22,depthWrite:false,blending:THREE.AdditiveBlending}),root);
    halo.scale.z=1.3;
    root.position.copy(start);
    root.quaternion.setFromUnitVectors(v(0,0,1),end.clone().sub(start).normalize());
    this.effects.push({root,life,age:0,update:(ratio,dt)=>{
      root.position.lerpVectors(start,end,ratio);root.rotateZ(dt*11);
    }});
  }

  spark(position,color,count=19) {
    const root = new THREE.Group();
    root.position.copy(position);
    this.scene.add(root);
    const dirs = [];
    const material = lightMaterial(color);
    const geometry = new THREE.OctahedronGeometry(.073);
    for (let i=0;i<count;i++) {
      const direction = v(random(i+4)-.5,random(i+28)-.24,random(i+57)-.48).normalize().multiplyScalar(1.3+random(i+11)*1.5);
      dirs.push(direction);
      this.mesh(geometry,material,root);
    }
    this.effects.push({root,age:0,life:.34,update:ratio => root.children.forEach((part,i) => {
      part.position.copy(dirs[i]).multiplyScalar(ratio);
      part.scale.setScalar((1-ratio)*1.2+.06);
    })});
  }

  dropEffect(item) {
    const color = DROP_COLORS[item.kind];
    const origin = v(item.x,.55,worldZ(item.depth));
    const root = new THREE.Group();
    this.scene.add(root);
    root.position.copy(origin);
    this.mesh(new THREE.OctahedronGeometry(item.kind==='experience'?.19:.23),lightMaterial(color),root);
    const trail = this.mesh(new THREE.TorusGeometry(.34,.016,6,20),lightMaterial(color),root);
    trail.rotation.x = Math.PI*.39;
    this.effects.push({root,age:0,life:item.life,update:(ratio,dt)=>{
      const flight = Math.max(0,(ratio-.36)/.64)**1.6;
      const end = v(this.battle.eyeX,1.36,ARENA.eyeOrigin-.52);
      root.position.lerpVectors(origin,end,flight);
      root.position.y += Math.sin(ratio*Math.PI)*.9;
      root.rotateY(dt*9);
      root.scale.setScalar(1-flight*.64);
    }});
  }

  ring(position,color,life,range) {
    const material = new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide,transparent:true,opacity:.75,depthWrite:false});
    const root = this.mesh(new THREE.RingGeometry(.88,1,60),material,this.scene);
    root.position.copy(position);
    root.rotation.x = -Math.PI/2;
    this.effects.push({root,age:0,life,update:ratio => {
      root.scale.setScalar(.22+ratio*range);
      material.opacity = .75*(1-ratio);
    }});
  }

  render(dt,tracking,point,tolerance,motionView,targeting={}) {
    const activeDt = this.battle.active ? dt : 0;
    this.clock += this.battle.paused ? 0 : dt;
    this.dust.position.y = Math.sin(this.clock*.36)*.45;
    if (this.demo) {
      this.demo.display.rotation.y = (this.battle.hero==='warden'?Math.PI-.32:0)+Math.sin(this.clock*.64)*.17;
      if (this.battle.hero==='saint') this.demo.display.position.y=.32+Math.sin(this.clock*1.3)*.095;
      this.demo.mixer.update(dt);
    }
    for (const enemy of this.battle.enemies) this.animateEnemy(enemy,activeDt);
    const advanceEffects = this.battle.paused || this.battle.progression.draft ? 0 : dt;
    for (const effect of this.effects) {
      effect.age += advanceEffects;
      const ratio = Math.min(1,effect.age/effect.life);
      if (ratio < 1) {
        effect.update(ratio,advanceEffects);
        continue;
      }
      this.scene.remove(effect.root);
      const resources = new Set();
      effect.root.traverse(node => {
        if (node.isMesh) { resources.add(node.geometry); resources.add(node.material); }
        if (node.isSprite) resources.add(node.material);
        if (node.isInstancedMesh) node.dispose();
      });
      resources.forEach(resource => resource.dispose());
    }
    this.effects = this.effects.filter(effect => effect.age < effect.life);
    this.kickback *= Math.exp(-advanceEffects*12);
    const {player,dodging,dodgeOffset} = this.battle;
    const comfort = this.reducedMotion.matches;
    this.cameraLaneX ??= player.x;
    if (!dodging) {
      this.cameraLaneX = comfort ? player.x :
        THREE.MathUtils.lerp(this.cameraLaneX,player.x,1-Math.exp(-dt*16));
    }
    const playing=this.battle.status==='playing';
    const nearest=this.battle.target;
    if (playing) {
      const narrow=this.camera.aspect<.88;
      const shoulder=narrow ? .77 : 1.30;
      const eye=this.cameraLaneX+shoulder+dodgeOffset*.15;
      this.camera.position.set(eye,narrow?2.24:2.16,ARENA.eyeOrigin+(narrow?4.45:4.12));
      if (!comfort) this.camera.position.y+=this.kickback*.18*Math.sin(this.clock*51);
      const focusDepth=THREE.MathUtils.clamp(nearest?.distance??8,ARENA.clearance,11);
      const focusHeight=nearest?Math.min(2,CREATURES[nearest.kind].height*.52):1.3;
      const blend=1-Math.exp(-dt*5.8);
      this.focusY=THREE.MathUtils.lerp(this.focusY??focusHeight,focusHeight,blend);
      this.focusDepth=THREE.MathUtils.lerp(this.focusDepth??focusDepth,focusDepth,blend);
      this.camera.lookAt(this.cameraLaneX+.035,this.focusY,worldZ(this.focusDepth));
    } else {
      this.camera.position.set(0,1.68,ARENA.eyeOrigin);
      this.camera.lookAt(0,1.65,ARENA.eyeOrigin-8.6);
    }
    this.camera.updateMatrixWorld();
    const sight=playing && !this.battle.training ? this.aimAt(point,tolerance,targeting) : null;
    this.selection=this.battle.training && playing ? nearest : sight?.target??null;
    this.selectionPoint=sight?.point??point;
    if (sight?.target && !sight.automatic && !targeting.controls) this.lastAimed=sight.target;
    this.focusRing.visible = !!this.selection;
    if (this.selection) this.focusRing.position.set(this.selection.x,.045,worldZ(this.selection.distance));
    this.warden?.update(this.battle,tracking,motionView,activeDt);
    this.sword?.update(activeDt);
    this.playerShadow.visible=playing;
    this.playerShadow.position.set(this.battle.eyeX,.024,ARENA.eyeOrigin);
    this.renderer.render(this.scene,this.camera);
  }
}
