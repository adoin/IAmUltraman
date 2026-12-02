import * as THREE from 'three';

const vec=()=>new THREE.Vector3(),quat=()=>new THREE.Quaternion();

// Retarget segment directions, not distances. A short arm and a long arm use
// the same rotation; the receiving rig always keeps its own bone lengths.
export class AvatarPose {
  constructor(root,{torso,head,wrist,ankle,reverse=false}) {
    this.root=root;
    root.updateMatrixWorld(true);
    this.inverseFacing=quat().setFromAxisAngle(new THREE.Vector3(0,1,0),reverse?Math.PI:0);
    this.facing=this.inverseFacing.clone().invert();
    this.links=[];
    const rootInv=root.getWorldQuaternion(quat()).invert();
    const add=(key,name,end)=>{
      const bone=root.getObjectByName(name);
      const rest=rootInv.clone().multiply(bone.getWorldQuaternion(quat()));
      let axis=new THREE.Vector3(0,1,0);
      if(end){
        axis=root.getObjectByName(end).getWorldPosition(vec()).sub(bone.getWorldPosition(vec())).normalize().applyQuaternion(rootInv);
      }
      this.links.push({key,bone,rest,axis,filtered:rest.clone(),base:bone.quaternion.clone(),weight:0,missing:1});
    };
    add('Torso',torso);add('Head',head);
    for(const side of ['L','R']){
      add('Upper'+side,'Upper'+side,'Fore'+side);
      add('Fore'+side,'Fore'+side,wrist+side);
      add('Thigh'+side,'Thigh'+side,'Shin'+side);
      add('Shin'+side,'Shin'+side,ankle+side);
    }
    this.rootInv=quat();this.parent=quat();this.desired=quat();this.frame=quat();
    this.up=vec();this.right=vec();this.forward=vec();this.basis=new THREE.Matrix4();
    this.applied=false;this.crouch=0;
  }
  restore() {
    if(!this.applied)return;
    for(const link of this.links)link.bone.quaternion.copy(link.base);
    this.applied=false;
  }
  reset(){
    this.restore();this.crouch=0;
    for(const l of this.links){l.weight=0;l.missing=1;l.filtered.copy(l.rest);}
  }
  apply(pose,dt,pace=0,accents=null){
    this.applied=true;
    const alpha=1-Math.exp(-dt*23);
    this.crouch+=((pose?.crouch??0)-this.crouch)*alpha;
    this.root.getWorldQuaternion(this.rootInv).invert();
    for(const l of this.links){
      l.base.copy(l.bone.quaternion);
      const sample=pose?.bones[l.key];
      if(sample){
        this.up.copy(sample).applyQuaternion(this.inverseFacing);
        const line=l.key==='Torso'?pose.shoulderLine:l.key==='Head'?pose.earLine:null;
        if(line){
          this.right.copy(line);
          if(this.right.x<0)this.right.negate();
          this.right.applyQuaternion(this.inverseFacing);
          this.forward.crossVectors(this.right,this.up);
        }
        if(line && this.forward.lengthSq()>.04){
          this.forward.normalize();this.right.crossVectors(this.up,this.forward).normalize();
          this.frame.setFromRotationMatrix(this.basis.makeBasis(this.right,this.up,this.forward));
          this.desired.copy(this.frame).multiply(this.facing).multiply(l.rest);
        }else {
          this.desired.setFromUnitVectors(l.axis,this.up).multiply(l.rest);
        }
        if(l.weight<.001)l.filtered.copy(this.desired);
        else l.filtered.slerp(this.desired,alpha);
        l.missing=0;
      }else l.missing+=dt;
      const target=sample||l.missing<.14?1:0;
      l.weight+=(target-l.weight)*alpha;
      if(l.weight<.001)continue;
      l.bone.parent.getWorldQuaternion(this.parent).premultiply(this.rootInv).invert();
      const stepping=(l.key.startsWith('Thigh')||l.key.startsWith('Shin')) && sample?.y<-.84;
      l.bone.quaternion.slerp(this.parent.multiply(l.filtered),l.weight*(stepping?1-.34*pace:1)*(1-(accents?.[l.key]??0)));
    }
  }
}

// Express the authored joint rotations in character axes, independent of Blender bone roll.
export function driveJoint(bone,x,y=0,z=0) {
  const {basis,inverse,rest,turn,angles}=bone.userData.drive;
  turn.setFromEuler(angles.set(x,y,z));
  bone.quaternion.copy(inverse).multiply(turn).multiply(basis).multiply(rest);
}

export function prepareJoint(body,name){
  const bone=body.getObjectByName(name);
  const basis=bone.parent.getWorldQuaternion(new THREE.Quaternion());
  bone.userData.drive={basis,inverse:basis.clone().invert(),rest:bone.quaternion.clone(),
    turn:new THREE.Quaternion(),angles:new THREE.Euler()};
  return bone;
}
