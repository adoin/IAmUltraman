import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('the Warden play mesh has weighted strike endpoints for both hands and feet',async()=>{
  const bytes=await readFile(new URL('../public/models/heroes/warden.glb',import.meta.url));
  const gltf=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
  assert.equal(gltf.skins.length,1);
  const names=gltf.skins[0].joints.map(i=>gltf.nodes[i].name);
  for(const side of ['L','R'])for(const bone of ['Shoulder','Upper','Fore','Palm','Thigh','Shin','Toe']){
    assert.ok(names.includes(bone+side),bone+side);
  }
  const triangles=gltf.meshes.flatMap(m=>m.primitives).reduce((sum,primitive)=>{
    assert.notEqual(primitive.attributes.WEIGHTS_0,undefined);
    assert.notEqual(primitive.attributes.JOINTS_0,undefined);
    return sum+gltf.accessors[primitive.indices].count/3;
  },0);
  assert.ok(triangles>12000 && triangles<30000);
  assert.ok(bytes.length<3_500_000);
});
