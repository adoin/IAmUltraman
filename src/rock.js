import * as THREE from 'three';

// Facets share their corner deformation. Thin mineral bands cross adjacent faces like broken slate.
export function stoneGeometry(seed){
  const geo=new THREE.IcosahedronGeometry(1,1), pos=geo.attributes.position, rgb=[];
  const c=new THREE.Color();
  for(let i=0;i<pos.count;i+=3){
    let h=0;
    for(let j=i;j<i+3;j++){
      const x=pos.getX(j),y=pos.getY(j),z=pos.getZ(j);
      const rough=.90+.15*Math.sin(x*8+y*5+seed)*Math.cos(z*7-seed);
      pos.setXYZ(j,x*rough+.16*y,THREE.MathUtils.clamp(y*rough,-.73,.75),z*rough*.82);
      h+=y+.32*x-.22*z;
    }
    const grain=Math.sin(i*12.94+seed)*.06,band=Math.abs(h/3+.08)<.14;
    c.setHex(band?0xac9b89:h>1?0x968780:0x68616a).multiplyScalar(.94+grain);
    for(let j=0;j<3;j++)rgb.push(c.r,c.g,c.b);
  }
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));geo.computeVertexNormals();
  return geo;
}
export const stoneMaterial=()=>new THREE.MeshStandardMaterial({vertexColors:true,roughness:.9,flatShading:true});
