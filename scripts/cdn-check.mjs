import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {CREATURES} from '../src/combat.js';

const metadata = JSON.parse(await readFile('dist/deployment.json','utf8'));
assert.ok(metadata.cdnBase,'Set ASSET_BASE_URL before building');
const base = new URL(metadata.cdnBase);
const prefix = base.pathname.replace(/\/$/,'')+'/assets/'+metadata.assetVersion+'/public/';
const browser = await chromium.launch({
  ...(process.env.CHROME_EXECUTABLE?{executablePath:process.env.CHROME_EXECUTABLE}:{channel:'chrome'}),
  headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
try {
  const context = await browser.newContext({permissions:['camera']});
  const requests = new Set();
  context.route(base.origin+'/**',async route=>{
    const name = new URL(route.request().url()).pathname;
    assert.ok(name.startsWith(prefix));
    const relative = decodeURIComponent(name.slice(prefix.length));
    const root = path.resolve('dist/public');
    const file = path.resolve(root,relative);
    assert.ok(file.startsWith(root+path.sep));
    const contentType = {'.js':'text/javascript','.wasm':'application/wasm','.glb':'model/gltf-binary'}[path.extname(file)]||'application/octet-stream';
    requests.add(relative);
    await route.fulfill({status:200,body:await readFile(file),contentType,headers:{'Access-Control-Allow-Origin':'*'}});
  });
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(String(error)));
  await page.goto(process.env.GAME_URL||'http://127.0.0.1:4173');
  await page.locator('#start-camera').click({timeout:60000});
  await page.locator('#hero-hold').waitFor({state:'visible',timeout:75000});
  await page.locator('#start-camera').click();
  await page.locator('#hud').waitFor({state:'visible',timeout:75000});
  await page.locator('#training-skip').click();
  await page.locator('#training-card').waitFor({state:'hidden'});
  await page.evaluate(async()=>{
    const {battle}=await import(document.querySelector('script[type=module]').src);
    battle.progression.gainExperience(battle.progression.goal);
  });
  await page.waitForFunction(()=>document.querySelector('#upgrade-input').textContent.includes('放松手指'));
  assert.ok([...requests].some(file=>file.endsWith('.wasm')));
  assert.ok(requests.has('models/pose_landmarker_lite.task'));
  assert.ok(requests.has('models/gesture_recognizer.task'));
  for (const creature of Object.keys(CREATURES)) assert.ok(requests.has('models/creatures/'+creature+'.glb'));
  assert.deepEqual(errors,[]);
  console.log('PASS all creature models, WASM, pose and gesture models from a separate HTTPS resource origin');
} finally {
  await browser.close();
}
