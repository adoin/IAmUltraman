import assert from 'node:assert/strict';
import path from 'node:path';

export async function checkBurnBuild(browser,url,artifacts){
  const page=await browser.newPage({viewport:{width:960,height:700}});
  page.setDefaultTimeout(40000);
  const errors=[];
  page.on('pageerror',error=>errors.push(String(error)));
  const shot=async name=>{if(artifacts)await page.screenshot({path:path.join(artifacts,name+'.png')});};
  try{
    await page.addInitScript(()=>localStorage.setItem('rift-training-v1-keyboard','done'));
    await page.goto(url);
    await page.locator('#start-keyboard:enabled').click();
    await page.evaluate(async()=>{
      const {battle:b,scene}=await import(document.querySelector('script[type=module]').src);
      b.spawnWave();b.enemies.forEach((e,i)=>Object.assign(e,{x:[0,1.4,4.9][i],distance:[2.7,5.1,6.3][i],hp:180,maxHp:180,arrivalAt:Infinity}));
      const run=window.buffCheck={b,scene,fire:[],bursts:0,until:null,watch:'ignite'};
      const previous=b.onEvent;
      b.onEvent=e=>{
        previous(e);
        if(e.type==='fire-burst')run.bursts++;
        if(e.type==='fire-damage'){
          run.fire.push({source:e.source,id:e.enemy.id,damage:e.damage});
          if(e.source===run.watch && run.until===null)run.until=b.time+.06;
        }
      };
      b.progression.random=()=>0;b.progression.gainExperience(b.progression.goal);
    });
    await page.locator('#upgrade-dialog[open]').waitFor();
    const card=page.locator('[data-upgrade="0"]');
    assert.match(await card.innerText(),/灼烧/);assert.match(await card.innerText(),/24/);
    assert.doesNotMatch(await card.innerText(),/[{}]|undefined/);
    await shot('ember-choice');
    await card.click();
    assert.equal(await page.evaluate(()=>document.getElementById('upgrade-dialog').open),false);
    const freeze=()=>page.waitForFunction(()=>{
      const r=window.buffCheck;
      if(r.until!==null && r.b.time>=r.until){r.b.paused=true;return true;}
      return false;
    });
    await page.keyboard.press('z');await freeze();
    assert.match(await page.locator('#burn-stacks').innerText(),/×2/);
    const marked=await page.evaluate(()=>{
      const {b,scene}=window.buffCheck;
      return b.enemies.map(e=>[e.id,e.hp,scene.actors.get(e.id).flames?.every(f=>f.visible)??false]);
    });
    assert.deepEqual(marked.map(m=>m.slice(1)),[[150,true],[180,false],[180,false]]);
    await shot('ember-branded');
    await page.evaluate(()=>{const r=window.buffCheck;r.b.paused=false;r.until=null;r.watch='blast';});
    await page.waitForFunction(()=>!window.buffCheck.b.action);
    await page.keyboard.press('x');await freeze();
    assert.ok(await page.locator('#buff-hits [data-kind="blast"]').count()>=2);
    assert.ok(await page.evaluate(()=>{
      const {b,bursts,fire}=window.buffCheck;
      return bursts===1 && fire.some(e=>e.source==='blast'&&e.damage===24) &&
        b.enemies[1].burn?.stacks===1 && b.enemies[2].hp===180;
    }));
    await shot('ember-eruption');
    assert.deepEqual(errors,[]);
    console.log('PASS draft to first burn, two marks, real splash damage, spread, range limit and HUD');
  }finally{await page.close();}
}
