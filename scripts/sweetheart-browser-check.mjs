import assert from 'node:assert/strict';
import path from 'node:path';

export async function checkSweetheart(browser,url,folder){
  const page=await browser.newPage({viewport:{width:1040,height:720}});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  try{
    await page.goto(url);
    await page.locator('#start-keyboard:enabled').waitFor({timeout:60000});
    await page.locator('input[value=sweetheart]').check();
    await page.locator('#start-keyboard').click();
    await page.locator('#training-card[data-step=lift]').waitFor();
    await page.locator('#training-skip').click();
    await page.evaluate(async()=>{
      const {battle,scene}=await import(document.querySelector('script[type=module]').src);
      window.witchCheck={battle,scene};
    });
    assert.equal(await page.locator('#capacitor').isVisible(),false);
    assert.equal(await page.locator('[data-action=starfall]').getAttribute('aria-disabled'),'true');
    for(const [i,key] of ['1','2','3'].entries()){
      await page.keyboard.press(key);
      await page.waitForFunction(n=>window.witchCheck.battle.cores===n && !window.witchCheck.battle.action,i+1);
    }
    assert.deepEqual(await page.evaluate(()=>window.witchCheck.scene.sweetheart.stars.map(s=>s.material.emissiveIntensity>1)),[true,true,true]);
    if(folder)await page.screenshot({path:path.join(folder,'sweetheart-battle.png')});
    await page.locator('[data-action=starfall]').click();
    await page.waitForFunction(()=>window.witchCheck.battle.cores===0 && window.witchCheck.battle.stats.kills>=1);
    assert.deepEqual(errors,[]);
    console.log('PASS Sweetheart keyboard spells, three visible sugar crystals and touch-button finisher');
  }finally{await page.close();}
}
