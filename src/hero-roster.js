import {SweetheartPose} from './sweetheart-pose.js';
import * as THREE from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';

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
