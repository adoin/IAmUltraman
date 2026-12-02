import {SweetheartPose} from './sweetheart-pose.js';
import * as THREE from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';

// Keep gesture silhouettes legible at the size of the roster captions.
export function drawRosterHands() {
  const outlines={
    fist:'M11 31 L8 25 Q6 22 7 18 L8 13 Q9 10 12 12 Q13 7 17 9 Q19 6 22 9 Q25 7 27 11 L29 17 Q34 16 34 20 Q34 24 30 27 L27 31 L26 35 L13 35 Z M12 12 L12 18 M17 10 L17 17 M22 10 L22 17 M28 17 Q24 16 21 20 Q20 22 23 23 L27 22',
    sword:'M12 34 L10 28 Q7 26 7 21 L7 18 Q8 15 11 17 L13 20 L13 7 Q13 3 16 3 Q18 3 18 7 L18 17 L19 5 Q19 2 22 2 Q24 2 24 6 L23 19 Q25 15 28 18 L30 21 Q34 19 34 23 Q34 27 29 30 L27 35 Z M13 22 Q16 19 19 22 L22 25 Q24 27 26 24 M24 21 L27 24',
    palm:'M13 34 L11 29 L4 21 Q2 18 4 17 Q6 15 9 18 L12 21 L9 10 Q8 7 11 6 Q13 5 14 9 L17 17 L15 5 Q15 2 17 2 Q20 1 20 5 L21 16 L22 4 Q22 1 25 2 Q27 2 27 5 L26 17 L29 8 Q30 5 32 6 Q35 7 33 10 L32 22 Q32 28 27 32 L26 35 Z',
  };
  for(const canvas of document.querySelectorAll('canvas[data-hand]')){
    const ctx=canvas.getContext('2d');
    if(!ctx)continue;
    ctx.scale(canvas.width/40,canvas.height/40);
    ctx.lineCap=ctx.lineJoin='round';ctx.lineWidth=1.65;
    ctx.fillStyle='#b9e6d51c';ctx.strokeStyle='#d2ede1';
    const shape=new Path2D(outlines[canvas.dataset.hand]);
    ctx.fill(shape);ctx.stroke(shape);
  }
}

export class HeroRoster {
  constructor(warden,saint,sweetheart) {
    this.scene=new THREE.Scene();
    this.camera=new THREE.OrthographicCamera(0,1,1,0,.1,3000);
    this.camera.position.z=1500;
    this.scene.add(new THREE.HemisphereLight(0xe9faf4,0x627475,2.0));
    for(const [x,y,z,color,power] of [[-.6,1,1,0xffe9cf,2.6],[1,.55,-.75,0x9adfdc,2.4]]){
      const light=new THREE.DirectionalLight(color,power);
      light.position.set(x,y,z);this.scene.add(light);
    }
    this.slots=[['warden',warden],['saint',saint],['sweetheart',sweetheart]].map(([id,asset])=>{
      const actor=clone(asset.scene);this.scene.add(actor);
      const mixer=new THREE.AnimationMixer(actor);
      if(id==='saint'){
        for(const name of ['EyeLightL','EyeLightR']) actor.getObjectByName(name).visible=false;
        mixer.clipAction(asset.animations.find(a=>a.name==='float')).play();
      }
      const witchPose=id==='sweetheart'?new SweetheartPose(actor):null;
      witchPose?.sample(null,0,0,true);
      actor.rotation.y=id==='saint'?.20:Math.PI-.20;
      const bounds=new THREE.Box3().setFromObject(actor);
      return {id,actor,mixer,witchPose,stage:document.getElementById('stage-'+id),
        size:bounds.getSize(new THREE.Vector3()),center:bounds.getCenter(new THREE.Vector3()),floor:bounds.min.y};
    });
  }
  render(renderer,canvas,dt,time,reduce) {
    const view=canvas.getBoundingClientRect();
    if(!view.width||!view.height)return;
    const camera=this.camera;
    if(camera.right!==view.width || camera.top!==view.height){
      camera.right=view.width;camera.top=view.height;camera.updateProjectionMatrix();
    }
    for (const slot of this.slots){
      const r=slot.stage.getBoundingClientRect(),saint=slot.id==='saint';
      const floating=saint||!!slot.witchPose;
      const scale=Math.min(r.height*(floating?.86:.92)/slot.size.y,r.width*.92/slot.size.x);
      const x=r.left+r.width/2-view.left;
      const y=view.bottom-r.bottom+r.height*(floating?.125:.045);
      slot.actor.scale.setScalar(scale);
      slot.actor.position.set(x-slot.center.x*scale,y-slot.floor*scale+(floating&&!reduce?Math.sin(time*1.4)*r.height*.009:0),0);
      slot.witchPose?.sample(null,time,0,reduce);
      if(!reduce)slot.mixer.update(dt);
      if(slot.id!=='sweetheart'){
        const split=(r.right-view.left)/view.width*100+'%';
        if(slot.split!==split){canvas.style.setProperty('--split-'+slot.id,split);slot.split=split;}
      }
    }
    renderer.render(this.scene,camera);
  }
}
