import assert from 'node:assert/strict';
import path from 'node:path';

export async function checkWardenImpact(browser,url,artifacts) {
  const page=await browser.newPage({viewport:{width:1040,height:720}});
  page.setDefaultTimeout(40000);
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  const capture=async name=>{if(artifacts)await page.screenshot({path:path.join(artifacts,name+'.png')});};
  try {
    await page.addInitScript(()=>localStorage.setItem('rift-training-v1-keyboard','done'));
    await page.goto(url);
    await page.locator('#start-keyboard:enabled').waitFor();
    await capture('warden-front');
    await page.locator('#start-keyboard').click();
    await page.evaluate(async()=>{
      const {battle,scene}=await import(document.querySelector('script[type=module]').src);
      battle.wave=3;battle.spawnWave();
      battle.enemies.forEach((e,i)=>{
        e.x=[0,1.75,-1.8][i];e.distance=[3.1,4.6,5.1][i];
        e.hp=e.maxHp=2400;e.arrivalAt=Infinity;
      });
      const run=window.wardenCheck={battle,scene,hits:[],misses:0};
      const previous=battle.onEvent;
      battle.onEvent=e=>{
        previous(e);
        if(e.type==='hit')run.hits.push({move:e.action.kind,id:e.enemy.id,time:battle.time});
        if(e.type==='miss')run.misses++;
      };
    });
    await capture('warden-back');
    for(const [kind,key] of [['punch','z'],['kick','v'],['pulse','1'],['lance','2'],['burst','3'],['chain','4']]){
      const aim=await page.evaluate(()=>{
        const {battle,scene}=window.wardenCheck;
        const enemy=battle.enemies[0];
        enemy.distance=3.1;
        const actor=scene.actors.get(enemy.id);
        const p=actor.source.hitBounds.getCenter(scene.camera.position.clone());
        actor.root.localToWorld(p).project(scene.camera);
        const rect=scene.canvas.getBoundingClientRect();
        return [rect.x+(1+p.x)*rect.width/2,rect.y+(1-p.y)*rect.height/2];
      });
      await page.mouse.move(...aim);
      await page.keyboard.press(key);
      await page.waitForFunction(kind=>{
        const {battle,hits}=window.wardenCheck,hit=hits.find(e=>e.move===kind);
        if(hit && battle.time-hit.time>=.06){battle.paused=true;return true;}
        return false;
      },kind);
      assert.ok(await page.evaluate(()=>{
        const {scene}=window.wardenCheck;
        return scene.warden.root.visible && scene.effects.some(e=>e.root.isInstancedMesh && e.age<e.life);
      }));
      await capture('warden-'+kind);
      await page.evaluate(()=>{window.wardenCheck.battle.paused=false;});
      await page.waitForFunction(()=>!window.wardenCheck.battle.action);
    }
    const stats=await page.evaluate(()=>window.wardenCheck.hits);
    for(const kind of ['chain','burst']) assert.ok(new Set(stats.filter(h=>h.move===kind).map(h=>h.id)).size>=2);
    await page.mouse.move(8,80);await page.keyboard.press('x');
    await page.waitForFunction(()=>window.wardenCheck.misses>0);
    assert.equal(await page.evaluate(()=>window.wardenCheck.hits.length),stats.length);
    assert.deepEqual(errors,[]);
    console.log('PASS Warden front/back, six contact effects, area hits, chain jumps and clean misses');
  } finally {await page.close();}
}
