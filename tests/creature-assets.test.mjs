import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {CREATURES} from '../src/combat.js';

for (const kind of Object.keys(CREATURES)) {
  test(kind+' exports a weighted skin and five authored animations',async () => {
    const data = await readFile(new URL('../public/models/creatures/'+kind+'.glb',import.meta.url));
    assert.equal(data.toString('ascii',0,4),'glTF');
    const model = JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12)));
    assert.equal(model.skins.length,1);
    assert.ok(model.skins[0].joints.length>=10);
    assert.deepEqual(model.animations.map(clip=>clip.name).sort(),['advance','attack','fall','idle','stagger']);
    const primitives = model.meshes.flatMap(mesh=>mesh.primitives);
    assert.ok(primitives.every(item=>item.attributes.JOINTS_0!==undefined&&item.attributes.WEIGHTS_0!==undefined));
    assert.ok(primitives.reduce((triangles,item)=>triangles+model.accessors[item.indices].count/3,0)<30000);
    assert.ok(data.length<6_000_000);
  });
}
