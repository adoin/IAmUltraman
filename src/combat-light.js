import * as THREE from 'three';

const cells={thermal:[0,.5],ion:[.5,.5],silk:[0,0],star:[.5,0]};
const forward=new THREE.Vector3(0,0,1);
const clamp=THREE.MathUtils.clamp;

// Four painted emission plates share one image. Black is optically transparent under additive blending.
export class CombatLight {
  constructor(host,atlas) {
    this.host=host;
    this.maps={};
    atlas.colorSpace=THREE.SRGBColorSpace;
    for(const [name,[x,y]] of Object.entries(cells)){
      const map=atlas.clone();map.repeat.set(.496,.496);map.offset.set(x+.002,y+.002);
      map.needsUpdate=true;this.maps[name]=map;
    }
  }
  sprite(name,tint=0xffffff){
    return new THREE.Sprite(new THREE.SpriteMaterial({map:this.maps[name],color:tint,
      blending:THREE.AdditiveBlending,depthWrite:false,transparent:true,toneMapped:false}));
  }
  animate(root,life,update) {
    this.host.scene.add(root);update(0,0);
    this.host.effects.push({root,life,age:0,update});
  }
  bloom(name,point,{size=1,life=.29,angle=0,turn=.2,rise=0,aspect=1,tint=0xffffff,opacity=1}={}) {
    const sprite=this.sprite(name,tint);
    sprite.position.copy(point);
    const reduced=this.host.reducedMotion.matches;
    this.animate(sprite,life,t=>{
      const expansion=reduced?.8:Math.min(1,.26+t*4.4)+.24*t;
      sprite.scale.set(size*expansion*aspect,size*expansion,1);
      sprite.material.rotation=angle+t*(reduced?0:turn);
      sprite.material.opacity=opacity*Math.min(1,.63+t*8)*(1-t*t);
      sprite.position.y=point.y+rise*t;
    });
  }
  wave(point,normal,color,radius,life,broken=false){
    const mat=new THREE.ShaderMaterial({uniforms:{ink:{value:new THREE.Color(color)},age:{value:0},
      segments:{value:broken?1:0}},transparent:true,depthWrite:false,side:THREE.DoubleSide,
      blending:THREE.AdditiveBlending,toneMapped:false,
      vertexShader:'varying vec2 at;void main(){at=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec2 at;uniform vec3 ink;uniform float age;uniform float segments;
      void main(){
        float r=length(at),a=atan(at.y,at.x),front=.12+.84*(1.-pow(1.-age,2.));
        float gap=r-front;
        float ridge=exp(-abs(gap)*115.), halo=exp(-abs(gap)*23.);
        float wake=exp(-abs(gap+.086)*86.)*.36+exp(-abs(gap+.12)*151.)*.22;
        float dash=smoothstep(-.80,-.35,cos(a*12.+age*1.1));
        float lum=(ridge+.28*halo)*mix(1.,.45+.55*dash,segments)+wake*dash;
        gl_FragColor=vec4(mix(ink,vec3(1.),ridge*.66),lum*pow(1.-age, .82));
        #include <colorspace_fragment>
      }`});
    const plane=new THREE.Mesh(new THREE.PlaneGeometry(2,2),mat);
    plane.position.copy(point);plane.quaternion.setFromUnitVectors(forward,normal);
    plane.scale.setScalar(radius*(this.host.reducedMotion.matches?.77:1));
    this.animate(plane,life,t=>{mat.uniforms.age.value=t;});
  }
}

// A tapered strip with a white filament and soft colored edges. It lies along the
// world-space trajectory and is built facing the camera at the moment of emission.
export function lightRibbon(path,camera,width,color,segments=32) {
  const uv=[],idx=[];
  for(let i=0;i<=segments;i++) {
    uv.push(i/segments,0,i/segments,1);
    if(i){const n=i*2;idx.push(n-2,n-1,n,n-1,n+1,n);}
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array((segments+1)*6),3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(idx);
  const mat=new THREE.ShaderMaterial({uniforms:{ink:{value:new THREE.Color(color)},head:{value:1},tail:{value:0},strength:{value:1}},
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,toneMapped:false,
    vertexShader:'varying vec2 at;void main(){at=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 at;uniform vec3 ink;uniform float head,tail,strength;
    void main(){float d=abs(at.y*2.-1.);float spine=exp(-15.*d);
      float edge=exp(-abs(d-.58)*20.)*.31;float mist=exp(-4.*d)*.6;
      float fade=smoothstep(tail-.012,tail+.06,at.x)*(1.-smoothstep(head-.04,head+.006,at.x));
      gl_FragColor=vec4(mix(ink,vec3(1.),spine*.87),(spine+edge+mist)*fade*strength);
      #include <colorspace_fragment>
    }`});
  const ribbon=new THREE.Mesh(geo,mat);
  shapeRibbon(ribbon,path,camera,width);
  return ribbon;
}

export function shapeRibbon(ribbon,path,camera,width){
  const position=ribbon.geometry.getAttribute('position'),segments=position.count/2-1;
  const p=new THREE.Vector3(),side=new THREE.Vector3(),eye=new THREE.Vector3();
  for(let i=0;i<=segments;i++){
    const t=i/segments;path.getPointAt(t,p);
    side.crossVectors(path.getTangentAt(t),eye.copy(camera.position).sub(p)).normalize();
    side.multiplyScalar(width*(.16+.84*Math.sin(t*Math.PI)**.56));
    position.setXYZ(2*i,p.x-side.x,p.y-side.y,p.z-side.z);
    position.setXYZ(2*i+1,p.x+side.x,p.y+side.y,p.z+side.z);
  }
  position.needsUpdate=true;ribbon.geometry.computeBoundingSphere();
}

export function revealRibbon(ribbon,head,tail,opacity=1){
  const u=ribbon.material.uniforms;
  u.head.value=clamp(head,0,1.05);u.tail.value=clamp(tail,-.08,1);u.strength.value=opacity;
}
