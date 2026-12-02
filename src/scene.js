import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {ARENA,CREATURES,MOVES,isMelee} from './combat.js';
import {chooseScreenTarget} from './targeting.js';
import {DROP_COLORS} from './progression.js';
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
    this.view = new THREE.Scene();
    this.viewCamera = new THREE.PerspectiveCamera(61,1,.025,16);
    this.view.add(new THREE.HemisphereLight(0xffe8c4,0x4c9892,2.6));
    const handKey = new THREE.DirectionalLight(0xffd4a6,2.5);
    handKey.position.set(-2,3,1);
    this.view.add(handKey);
    this.makeArena();
    this.makeViewmodel();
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
    this.camera.aspect = this.viewCamera.aspect = aspect;
    this.camera.fov = aspect < 1 ? 67 : 61;
    this.viewCamera.fov = aspect < 1 ? 72 : 61;
    this.camera.updateProjectionMatrix();
    this.viewCamera.updateProjectionMatrix();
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

  makeViewmodel() {
    const leather = standard(0x263335,.88,.18);
    const plate = standard(0x7f8880,.39,.72);
    const seal = lightMaterial(0x8bffda);
    const bronze = standard(0xc39254,.38,.59);
    this.gloves = [-1,1].map(side => {
      const hand = new THREE.Group();
      this.view.add(hand);
      const forearm = this.mesh(new THREE.CylinderGeometry(.15,.195,.88,7),leather,hand,0,-.41,0);
      forearm.rotation.x = -Math.PI*.25;
      this.box(.3,.45,.24,plate,hand,0,-.27,.07).rotation.x = -.62;
      this.box(.24,.05,.13,bronze,hand,0,-.17,.208).rotation.x = -.37;
      this.mesh(new THREE.IcosahedronGeometry(.156,1),leather,hand,0,.02,-.045).scale.set(1.12,.9,.73);
      this.box(.27,.11,.1,plate,hand,0,.086,-.14);
      for (let i=0;i<3;i++) this.box(.055,.052,.026,seal,hand,(i-1)*.07,.088,-.202);
      this.mesh(new THREE.IcosahedronGeometry(.085,0),leather,hand,-side*.156,-.006,-.027);
      hand.userData.fingers = Array.from({length:4},(_,i) => {
        const joint = new THREE.Group();
        joint.position.set((i-1.5)*.07,.102,-.10);
        hand.add(joint);
        this.box(.051,.107,.065,leather,joint,0,.046,0);
        this.box(.047,.072,.059,plate,joint,0,.124,.013);
        return joint;
      });
      return hand;
    });
    this.boots = [-1,1].map(side => {
      const boot = new THREE.Group();
      this.view.add(boot);
      this.box(.23,.25,.69,leather,boot,0,0,-.18);
      this.box(.249,.075,.76,plate,boot,0,-.11,-.16);
      this.box(.24,.133,.23,plate,boot,0,.095,-.45);
      this.box(.17,.026,.17,bronze,boot,0,.174,-.365);
      this.box(.18,.036,.1,seal,boot,-side*.009,.19,-.29);
      boot.visible = false;
      return boot;
    });
    this.seal = new THREE.Group();
    this.seal.position.set(0,-.24,-1.55);
    this.view.add(this.seal);
    for (const [radius,tube,sides] of [[.21,.012,6],[.28,.008,3],[.32,.008,24]]) {
      this.mesh(new THREE.TorusGeometry(radius,tube,5,sides),lightMaterial(0x95ffd6),this.seal);
    }
    this.seal.visible = false;
    this.shield = this.mesh(new THREE.RingGeometry(.34,.36,6),new THREE.MeshBasicMaterial({
      color:0x95ffd6,transparent:true,opacity:.78,side:THREE.DoubleSide,
    }),this.view,0,-.14,-1.58);
    this.shield.visible = false;
  }

  async loadAssets() {
    const loader = new GLTFLoader();
    const heroes=Promise.all(['sword-saint','sword-hand'].map(kind=>
      loader.loadAsync(new URL('../public/models/heroes/'+kind+'.glb',import.meta.url).href)));
    const [heroAssets]=await Promise.all([heroes,Promise.all(Object.keys(CREATURES).map(async kind => {
      const asset = await loader.loadAsync(modelURL(kind));
      asset.hitBounds = new THREE.Box3().setFromObject(asset.scene);
      this.models.set(kind,asset);
    }))]);
    this.sword=new SwordArt(this,...heroAssets);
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
    const model = saint?this.sword.model:this.models.get('cinder-walker');
    const display = clone(model.scene);
    display.scale.setScalar(3.6);
    display.position.set(saint?1.15:0,saint?.28:0,saint?-4.5:-6.7);
    if (saint) for (const name of ['EyeLightL','EyeLightR']) display.getObjectByName(name).visible=false;
    const mixer = new THREE.AnimationMixer(display);
    mixer.clipAction(model.animations.find(clip => clip.name===(saint?'float':'idle'))).play();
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
      const root = clone(source.scene);
      root.scale.setScalar(spec.height);
      const mixer = new THREE.AnimationMixer(root);
      const marker = this.mesh(new THREE.RingGeometry(.83,.89,36),new THREE.MeshBasicMaterial({
        color:0xffb076,side:THREE.DoubleSide,transparent:true,opacity:0,depthWrite:false,
      }),this.scene);
      const shadow = this.mesh(new THREE.CircleGeometry(.92,26),new THREE.MeshBasicMaterial({
        color:0x10191a,transparent:true,opacity:.46,depthWrite:false,
      }),this.scene);
      marker.rotation.x = shadow.rotation.x = -Math.PI/2;
      this.scene.add(root);
      this.actors.set(enemy.id,{root,mixer,marker,shadow,source,current:null,clip:'',distance:enemy.distance});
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
    mixer.update(dt);
  }

  aimAt(point,tolerance=0) {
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
      if (CREATURES[enemy.kind].height<1.7 && depth<4.8) bounds.top -= .10;
      candidates.push({enemy,bounds,box,center,contact,depth});
    }
    const match = chooseScreenTarget(point,candidates,tolerance);
    if (!match) return {target:null,point,contact:null};
    const assistRay = new THREE.Ray(this.camera.position,match.center.clone().sub(this.camera.position).normalize());
    const hit = match.contact??assistRay.intersectBox(match.box,v())??match.center;
    const {enemy} = match;
    return {target:enemy,point,contact:{x:hit.x-enemy.x,y:hit.y,z:hit.z-worldZ(enemy.distance)}};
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
      for (const effect of this.effects) effect.age=effect.life;
    }
    if (action && MOVES[action.kind]?.sword) {
      this.sword?.event(event);
      return;
    }
    if (type==='drop') {
      this.dropEffect(item);
    } else if (type==='burn') {
      this.spark(v(enemy.x,CREATURES[enemy.kind].height*.47,worldZ(enemy.distance)+.15),0xff7941,6);
    } else if (type==='launch') {
      const move = MOVES[action.kind];
      const sign = action.side==='left'?-1:1;
      this.projectile(v(this.battle.eyeX+sign*.4,1.55,ARENA.eyeOrigin-1.34),
        this.impactPoint(action),move.color,move.impact-move.release,action.kind);
      this.kickback = .034;
    } else if (type==='enemy-launch' && attack.kind==='shot') {
      const creature = CREATURES[enemy.kind];
      this.projectile(v(enemy.x,creature.height*.62,worldZ(enemy.distance)),
        v(attack.aim,1.48,ARENA.eyeOrigin+.1),creature.color,attack.travel,'enemy');
    } else if (type==='enemy-launch' && attack.kind==='surge') {
      this.ring(v(enemy.x,.06,worldZ(enemy.distance)),0xff8f71,attack.travel,this.battle.rangeTo(enemy)+1);
    } else if (type==='hit') {
      this.spark(enemy===action.target ? this.impactPoint(action) :
        v(enemy.x,CREATURES[enemy.kind].height*.52,worldZ(enemy.distance)+.1),
      event.critical ? 0xffd247 : MOVES[action.kind].color??0xffc292,event.critical?24:19);
      if (action.kind==='burst') this.ring(v(enemy.x,.05,1.6-enemy.distance),0xffa86a,.41,3.8);
      if (action.kind==='chain' && enemy!==action.target) {
        this.projectile(v(action.target.x,1.2,1.6-action.target.distance),
          v(enemy.x,CREATURES[enemy.kind].height*.52,1.6-enemy.distance),MOVES.chain.color,.17,'chain');
      }
      this.kickback = action.kind==='kick'?.09:.055;
    } else if (type==='defense' && event.outcome==='damage') {
      this.kickback = .10;
    } else if (type==='defense' && event.outcome==='ward-block') {
      this.ring(v(this.battle.eyeX,.08,ARENA.eyeOrigin),DROP_COLORS.ward,.4,2);
    }
  }

  projectile(start,end,color,life,kind) {
    const root = new THREE.Group();
    this.scene.add(root);
    const size = kind==='lance' ? .16 : kind==='burst' ? .22 : .12;
    const solid = lightMaterial(color);
    const core = this.mesh(new THREE.IcosahedronGeometry(size,1),solid,root);
    core.scale.z = kind==='lance'?3.5:1.7;
    const halo = this.mesh(new THREE.SphereGeometry(size*2.4,10,8),
      new THREE.MeshBasicMaterial({color,transparent:true,opacity:.22,depthWrite:false,blending:THREE.AdditiveBlending}),root);
    halo.scale.z = kind==='lance'?2.7:1.3;
    root.quaternion.setFromUnitVectors(v(0,0,1),end.clone().sub(start).normalize());
    this.effects.push({root,life,age:0,update:(ratio,dt) => {
      root.position.lerpVectors(start,end,ratio);
      if (kind==='burst') root.position.y += Math.sin(ratio*Math.PI)*1.85;
      root.rotateZ(dt*11);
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

  render(dt,tracking,point,tolerance,motionView) {
    const activeDt = this.battle.active ? dt : 0;
    this.clock += this.battle.paused ? 0 : dt;
    this.dust.position.y = Math.sin(this.clock*.36)*.45;
    if (this.demo) {
      this.demo.display.rotation.y = Math.sin(this.clock*.64)*.17;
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
    this.camera.position.x = this.cameraLaneX+dodgeOffset*(comfort?.44:1);
    this.camera.position.z = ARENA.eyeOrigin;
    const bob = motionView||comfort ? 0 : this.kickback*Math.sin(this.clock*65);
    this.camera.position.y = 1.68+bob;
    const nearest = this.battle.target;
    const distance = nearest ? this.battle.rangeTo(nearest) : Infinity;
    const height = nearest ? CREATURES[nearest.kind].height : 2;
    const nearSmall = height<1.7 ? THREE.MathUtils.clamp((6-distance)/3.4,0,1) : 0;
    const focus = motionView ? .62 : distance<5 && height>4 ? 2.25 : 1.71-nearSmall*1.58;
    this.focusY = THREE.MathUtils.lerp(this.focusY??1.71,focus,1-Math.exp(-dt*3.2));
    this.camera.lookAt(this.camera.position.x,this.focusY,ARENA.eyeOrigin-8.6);
    this.selection = this.battle.status==='playing' ?
      (this.battle.training ? nearest : this.aimAt(point,tolerance).target) : null;
    this.focusRing.visible = !!this.selection;
    if (this.selection) this.focusRing.position.set(this.selection.x,.045,worldZ(this.selection.distance));
    if (this.battle.hero==='saint') {
      for (const part of [...this.gloves,...this.boots,this.seal,this.shield]) part.visible=false;
    } else if (motionView && (!this.battle.action || this.battle.action.prepared)) this.animateTrackedViewmodel(tracking,dt);
    else this.animateViewmodel(tracking);
    this.sword?.update(activeDt,tracking,motionView);
    this.renderer.autoClear = true;
    this.renderer.render(this.scene,this.camera);
    this.renderer.autoClear = false;
    this.renderer.clearDepth();
    this.renderer.render(this.view,this.viewCamera);
    this.sword?.drawPortrait();
  }

  animateTrackedViewmodel(tracking,dt) {
    const {action,status,guard} = this.battle;
    const display = status==='playing';
    const alpha = 1-Math.exp(-dt*19);
    const clamp = THREE.MathUtils.clamp;
    const wide = this.camera.aspect<.88 ? .27 : .43;
    for (const [index,hand] of this.gloves.entries()) {
      const side = index===0 ? 'left' : 'right';
      const sign = index===0 ? -1 : 1;
      const {hand:wrist,foot} = tracking?.limbs?.[side]??{};
      const thrust = clamp(wrist?.depth??0,-.1,1.25);
      hand.visible = display&&!!wrist;
      if (wrist) {
        const y = clamp(-.24-wrist.y*.37,-.78,.27);
        hand.position.lerp(v(sign*wide+clamp(wrist.x,-1.55,1.55)*.35,y,-1.04-thrust*.55),alpha);
        hand.rotation.set(.18-thrust*.59,sign*.15,-sign*.13-clamp(wrist.x,-1,1)*.22);
        const open = tracking.seal||tracking.armed;
        hand.userData.fingers.forEach((finger,i)=>{finger.rotation.set(open?.11+i*.075:1.68,0,0);});
      }
      const boot = this.boots[index];
      boot.visible = display&&!!foot&&action?.kind==='kick'&&action.side===side;
      if (boot.visible) {
        const depth = clamp(foot.depth,0,1.5);
        const y = clamp(-.62-(foot.y-1)*.36,-1.22,.05);
        boot.position.set(sign*.29+clamp(foot.x,-1.6,1.6)*.39,y,-1.06-depth*.68);
        boot.rotation.set(-.36+depth*.65,sign*.14,sign*.1);
      }
    }
    this.seal.visible = display&&!!tracking?.seal&&(!action||!action.released);
    if (this.seal.visible) {
      const left = this.gloves[0].position, right = this.gloves[1].position;
      this.seal.position.lerp(v().addVectors(left,right).multiplyScalar(.5),alpha);
      this.seal.scale.setScalar(.5+tracking.charge*.7);
      this.seal.rotation.z = this.clock*1.7;
      this.seal.children.forEach(mesh=>mesh.material.color.set(MOVES[tracking.seal].color));
    }
    this.shield.visible = display&&guard;
  }

  animateViewmodel(tracking) {
    const {action,status,guard} = this.battle;
    const display = status==='playing';
    const move = action && MOVES[action.kind];
    const skill = action && !isMelee(action.kind);
    const forming = display && (tracking?.seal || skill);
    const tight = action ? Math.max(0,1-Math.abs((action.age-action.windup-move.impact)/(move.end*.54))) : 0;
    const hold = skill && action.age < action.windup + move.release;
    const step = Math.sin(this.clock*2.4)*.014;
    const formingKind = skill ? action.kind : tracking?.seal;
    const reachX = action?.point ? (action.point.x-.5)*Math.min(1.4,this.viewCamera.aspect)*tight : 0;
    const reachY = action?.point ? (.56-action.point.y)*tight*.64 : 0;
    for (const [i,hand] of this.gloves.entries()) {
      const side = i===0?-1:1;
      const chosen = action?.side === (side<0?'left':'right');
      const base = this.camera.aspect<.88?.32:.48;
      hand.visible = display;
      hand.position.set(side*base,-.55+step*side,-.99);
      hand.rotation.set(.15,side*.18,-side*.13);
      const open = forming && (hold || !action || chosen);
      hand.userData.fingers.forEach((finger,index) => {
        finger.rotation.x = open ? .11+index*.075 : 1.68;
        finger.rotation.z = open ? (index-1.5)*.075 : 0;
      });
      if (guard) {
        hand.position.y += .32;
        hand.rotation.z = -side*.31;
      } else if (action?.kind==='punch' && chosen) {
        hand.position.set(side*(base-.18*tight),-.51+.26*tight,-.98-.66*tight);
        hand.position.x += reachX;
        hand.position.y += reachY;
        hand.rotation.x -= .6*tight;
      } else if (forming) {
        const bind = hold || !action;
        const y = ({pulse:-.27,lance:-.06,burst:-.56,chain:-.23})[formingKind]??-.27;
        hand.position.x = side*(bind?.19:base+.15*tight);
        hand.position.y = bind ? y+(formingKind==='chain'?side*.08:0) : -.34+.13*tight;
        hand.position.z = bind ? -1.36 : -.96-(chosen?.52:.27)*tight;
        hand.rotation.z = -side*(bind?.55:.19);
        hand.rotation.x = bind?.31:-.48*tight;
      }
      const boot = this.boots[i];
      boot.visible = display && action?.kind==='kick' && chosen;
      if (boot.visible) {
        boot.position.set(side*(.30-.24*tight),-.86+.59*tight,-.88-.83*tight);
        boot.position.x += reachX;
        boot.position.y += reachY;
        boot.rotation.set(-.4+1.0*tight,side*.16,side*.12);
      }
    }
    this.seal.visible = !!(forming && (tracking?.seal || hold));
    if (this.seal.visible) {
      const charge = hold ? Math.min(1,.18+action.age/(action.windup+move.release)) : tracking?.charge??0;
      this.seal.scale.setScalar(.50+charge*.7);
      this.seal.rotation.z = this.clock*1.7;
      const kind = formingKind;
      this.seal.position.y = ({pulse:-.27,lance:-.06,burst:-.55,chain:-.23})[kind]??-.27;
      this.seal.children.forEach(mesh => mesh.material.color.set(MOVES[kind].color));
    }
    this.shield.visible = display && guard;
  }
}
