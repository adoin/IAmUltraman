import assert from 'node:assert/strict';
import path from 'node:path';

export async function checkSwordHero(browser,url,artifactDir) {
  const page=await browser.newPage({viewport:{width:1080,height:740}});
  page.setDefaultTimeout(40000);
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{if (m.type()==='error'&&/shader|webgl|three/i.test(m.text())) errors.push(m.text());});
  const shot=async name=>{if(artifactDir)await page.screenshot({path:path.join(artifactDir,name+'.png')});};
  try {
    await page.goto(url);
    await page.locator('#start-keyboard:enabled').waitFor({timeout:65000});
    await page.locator('input[value=saint]').check();
    await shot('saint-entry');
    await page.locator('#start-keyboard').click();
    for (const [i,kind] of ['sweep','cleave','counter','rain'].entries()){
      await page.locator('#training-card[data-step="'+kind+'"]').waitFor();
      await page.keyboard.press(String(i+1));
    }
    await page.locator('#training-card[data-step=dodge]').waitFor();await page.keyboard.press('q');
    await page.locator('#training-card').waitFor({state:'hidden'});
    assert.equal(await page.locator('.melee-controls').isVisible(),false);
    await page.evaluate(async()=>{
      const {battle}=await import(document.querySelector('script[type=module]').src);
      window.saintBattle=battle;
      const e=battle.enemies[0];e.hp=e.maxHp=1600;e.readyAt=Infinity;
    });
    await page.locator('[data-action=sweep]').click();
    await page.waitForFunction(()=>window.saintBattle.intent===1&&!window.saintBattle.action);
    await page.keyboard.press('2');
    await page.waitForFunction(()=>window.saintBattle.intent===2&&!window.saintBattle.action);
    await page.evaluate(()=>{window.saintBattle.intent=10;});
    await page.keyboard.press('4');
    await page.waitForFunction(()=>{
      const b=window.saintBattle;
      if(b.action?.kind==='rain'&&b.action.age>.48){b.paused=true;return true;}
      return false;
    });
    await shot('saint-golden-eyes');
    await page.setViewportSize({width:390,height:758});
    for(const b of await page.locator('.sword-controls button').all()){
      const box=await b.boundingBox();
      assert.ok(box&&box.x>=0&&box.x+box.width<=391);
    }
    await shot('saint-ultimate-mobile');
    await page.evaluate(()=>{window.saintBattle.paused=false});
    await page.waitForFunction(()=>!window.saintBattle.action);
    assert.deepEqual(errors,[]);
    console.log('PASS Sword Saint selection, all training steps, combat intent, ultimate shader and mobile controls');
  } finally {await page.close();}
}
