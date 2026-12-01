import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';

const artifactDir = process.env.BROWSER_ARTIFACT_DIR;
if (artifactDir) await mkdir(artifactDir,{recursive:true});
const browser = await chromium.launch({
  ...(process.env.CHROME_EXECUTABLE?{executablePath:process.env.CHROME_EXECUTABLE}:{channel:'chrome'}),
  headless:true,
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({viewport:{width:1366,height:850}});
  const errors = [];
  page.on('pageerror',error=>errors.push(String(error)));
  const state = () => page.evaluate(async () => {
    const {battle} = await import(document.querySelector('script[type=module]').src);
    return {status:battle.status,time:battle.time,paused:battle.paused};
  });
  const capture = async name => {if (artifactDir) await page.screenshot({path:path.join(artifactDir,name+'.png')});};
  const waitForArena = () => page.waitForFunction(()=>!document.querySelector('#start-keyboard').disabled,{},{timeout:60000});
  await page.goto(process.env.GAME_URL||'http://127.0.0.1:4173');
  await waitForArena();
  await capture('landing-desktop');
  await page.locator('#start-keyboard').click();
  assert.equal((await state()).status,'playing');
  assert.equal(await page.locator('#enemy-name').textContent(),'炭岩行者');
  await page.keyboard.press('2');
  await page.waitForFunction(()=>document.querySelector('#enemy-hp').value<100);
  await page.locator('#settings-open').click();
  await page.locator('#language').selectOption('en');
  assert.equal(await page.locator('#enemy-name').textContent(),'Cinder Walker');
  const settingsPaused = await state();
  assert.equal(settingsPaused.paused,true);
  assert.equal((await state()).time,settingsPaused.time);
  await page.keyboard.press('Escape');
  await page.locator('#pause').click();
  assert.equal(await page.locator('#pause').textContent(),'Resume');
  const manualPaused = await state();
  assert.equal(manualPaused.paused,true);
  assert.equal((await state()).time,manualPaused.time);
  await page.locator('#pause').click();
  await page.evaluate(async()=>{
    const {battle}=await import(document.querySelector('script[type=module]').src);
    window.browserCheckBattle=battle;
  });
  await page.keyboard.down('w');
  await page.waitForFunction(()=>window.browserCheckBattle.player.depth>.45);
  await page.keyboard.up('w');
  await capture('battle-desktop');

  await page.setViewportSize({width:390,height:844});
  await page.reload();
  await waitForArena();
  assert.equal(await page.locator('#welcome-title').textContent(),'Rift Resonance');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await capture('landing-mobile');
  await page.locator('#start-keyboard').click();
  for (const button of await page.locator('.combat-controls button').all()) {
    const box = await button.boundingBox();
    assert.ok(box.x>=0 && box.x+box.width<=390.5,await button.textContent());
  }
  await page.evaluate(async () => {
    const {battle} = await import(document.querySelector('script[type=module]').src);
    battle.progression.gainExperience(battle.progression.goal);
    const handler = battle.onEvent;
    battle.onEvent = event => {
      if (event.type==='action') window.lastTestAction=[event.action.kind,event.action.side];
      handler(event);
    };
  });
  await page.locator('#upgrade-dialog').waitFor({state:'visible'});
  for (const choice of await page.locator('[data-upgrade]').all()) {
    const box = await choice.boundingBox();
    assert.ok(box.x>=0 && box.x+box.width<=390.5);
  }
  await capture('upgrade-mobile');
  await page.locator('[data-upgrade="1"]').click();
  await page.locator('#upgrade-dialog').waitFor({state:'hidden'});
  await page.locator('[data-action=kick][data-side=right]').click();
  assert.deepEqual(await page.evaluate(()=>window.lastTestAction),['kick','right']);
  await capture('battle-mobile');

  await page.setViewportSize({width:1366,height:850});
  await page.evaluate(async()=>{
    const {battle}=await import(document.querySelector('script[type=module]').src);
    window.browserCheckBattle=battle;
    battle.start();
    battle.spawnWave();
    battle.enemies.forEach((enemy,index)=>{
      enemy.x=[-3.6,3.6,0][index];
      enemy.distance=[7.5,7.5,12][index];
      enemy.readyAt=enemy.staggerUntil=Infinity;
    });
  });
  await page.mouse.move(345,515);
  await page.locator('#reticle.locked').waitFor();
  await page.keyboard.press('1');
  await page.waitForFunction(()=>window.browserCheckBattle.enemies[0]?.hp===0&&!window.browserCheckBattle.action);
  await page.mouse.move(1020,515);
  await page.locator('#reticle.locked').waitFor();
  await capture('aim-right');
  await page.keyboard.press('2');
  await page.waitForFunction(()=>window.browserCheckBattle.enemies[1]?.hp===0&&!window.browserCheckBattle.action);
  await page.locator('#upgrade-dialog').waitFor({state:'visible'});
  await capture('upgrade-desktop');
  const draft = await page.evaluate(()=>window.browserCheckBattle.progression.draft.options[1]);
  await page.keyboard.press('2');
  await page.locator('#upgrade-dialog').waitFor({state:'hidden'});
  assert.equal(await page.evaluate(key=>window.browserCheckBattle.progression.ranks[key],draft),1);
  assert.equal(await page.evaluate(()=>document.activeElement.id),'game');
  await page.mouse.move(75,210);
  await page.waitForFunction(()=>!document.querySelector('#reticle').classList.contains('locked'));
  await page.keyboard.press('3');
  await page.waitForFunction(()=>document.querySelector('#feedback').textContent==='Missed');
  assert.equal(await page.evaluate(async()=>{
    const {battle}=await import(document.querySelector('script[type=module]').src);
    return battle.enemies[2].hp;
  }),63);
  await page.evaluate(()=>{
    const {progression}=window.browserCheckBattle;
    progression.gainExperience(progression.goal);
  });
  await page.locator('#upgrade-dialog').waitFor({state:'visible'});
  await page.locator('#upgrade-dialog').waitFor({state:'hidden',timeout:16000});
  await page.getByText(/Random upgrade/).waitFor();

  await page.evaluate(async () => {
    const entry = document.querySelector('script[type=module]').src;
    const {battle} = await import(entry);
    const combat = new URL('./combat.js',entry);
    combat.search = new URL(entry).search;
    const {WAVES} = await import(combat.href);
    battle.wave = WAVES.length-1;
    battle.spawnWave();
    battle.target.distance += 2;
    battle.enemies.find(enemy=>enemy.kind==='granite-sovereign').distance = 7.5;
    battle.time += 1;
    battle.action = null;
    for (const enemy of battle.enemies) enemy.readyAt = Infinity;
  });
  await page.mouse.move(683,425);
  await page.waitForFunction(()=>document.querySelector('#enemy-name').textContent==='Granite Sovereign');
  await capture('final-boss');
  assert.deepEqual(errors,[]);
  console.log('PASS movement, directional hits, empty-screen miss, desktop/mobile upgrade, timeout and final boss rendering');
} finally {
  await browser.close();
}
