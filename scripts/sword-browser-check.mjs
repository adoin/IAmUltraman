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
    for(const [kind,key] of [['fistBlade','z'],['heelBlade','v'],['sweep','1'],['cleave','2'],['counter','3'],['rain','4']]){
      await page.locator('#training-card[data-step="'+kind+'"]').waitFor();
      await page.keyboard.press(key);
    }
    await page.locator('#training-card[data-step=dodge]').waitFor();await page.keyboard.press('q');
    await page.locator('#training-card').waitFor({state:'hidden'});
    assert.ok(await page.locator('.melee-controls').isVisible());
    assert.equal(await page.locator('#capacitor').isVisible(),false);
    await page.evaluate(async()=>{
      const {battle,scene}=await import(document.querySelector('script[type=module]').src);
      window.saintBattle=battle;
      window.saintScene=scene;
      const e=battle.enemies[0];e.hp=e.maxHp=1600;e.readyAt=Infinity;
      const animate=scene.lightFX.animate.bind(scene.lightFX);
      window.saintLaunches=[];
      scene.lightFX.animate=(root,life,update)=>{
        if(root.name==='fistBlade'||root.name==='heelBlade'){
          const {kind,side}=battle.action;
          const joint=(kind==='fistBlade'?'Wrist':'Ankle')+(side==='left'?'L':'R');
          const anchor=scene.sword.actor.getObjectByName(joint).getWorldPosition(scene.camera.position.clone());
          const v=root.children[0].geometry.getAttribute('position');
          const start=anchor.clone().fromBufferAttribute(v,0).lerp(anchor.clone().fromBufferAttribute(v,1),.5);
          window.saintLaunches.push({kind,side,error:anchor.distanceTo(start)});
          if(window.captureBlade){
            window.captureBlade=false;
            let captured=false;
            animate(root,life,(ratio,dt)=>{
              update(ratio,dt);
              if(!captured && ratio>=.25){
                captured=true;battle.paused=true;window.bladeCaptured=true;
              }
            });
            return;
          }
        }
        animate(root,life,update);
      };
    });
    await page.locator('[data-action=sweep]').click();
    await page.waitForFunction(()=>window.saintBattle.intent===1&&!window.saintBattle.action);
    assert.ok(await page.evaluate(()=>{
      const {sword,camera,scene}=window.saintScene;
      return sword.actor.visible && sword.actor.parent===scene && camera.position.z>sword.actor.position.z+2 &&
        sword.eyes.every(({lid,flare})=>!lid.visible&&!flare.visible);
    }));
    await shot('saint-follow-camera');
    await page.keyboard.press('2');
    await page.waitForFunction(()=>window.saintBattle.intent===2&&!window.saintBattle.action);
    for(const [i,key] of ['z','x','c','v'].entries()){
      const capture=!!artifactDir && (i===0 || i===3);
      if(capture)await page.evaluate(()=>{window.bladeCaptured=false;window.captureBlade=true;});
      await page.keyboard.press(key);
      if(capture){
        await page.waitForFunction(()=>window.bladeCaptured);
        await shot(i===0?'saint-fist-blade':'saint-heel-blade');
        await page.evaluate(()=>{window.saintBattle.paused=false;});
      }
      await page.waitForFunction(n=>window.saintBattle.intent===n+3&&!window.saintBattle.action,i);
    }
    const launch=await page.evaluate(()=>window.saintLaunches);
    assert.deepEqual(launch.map(l=>[l.kind,l.side]),[['fistBlade','left'],['fistBlade','right'],['heelBlade','left'],['heelBlade','right']]);
    assert.ok(launch.every(l=>l.error<.001));
    await page.evaluate(()=>{window.saintBattle.intent=10;});
    await page.keyboard.press('4');
    await page.waitForFunction(()=>{
      const b=window.saintBattle;
      if(b.action?.kind==='rain'&&b.action.age>.48){b.paused=true;return true;}
      return false;
    });
    await shot('saint-golden-eyes');
    assert.ok(await page.evaluate(()=>window.saintScene.sword.eyes.every(({lid,flare})=>
      lid.visible && flare.visible && flare.position.distanceTo(window.saintScene.sword.actor.position)<2.4)));
    await page.setViewportSize({width:390,height:758});
    for(const b of await page.locator('.sword-controls button').all()){
      const box=await b.boundingBox();
      assert.ok(box&&box.x>=0&&box.x+box.width<=391);
    }
    await shot('saint-ultimate-mobile');
    await page.evaluate(()=>{window.saintBattle.paused=false});
    await page.waitForFunction(()=>!window.saintBattle.action);
    assert.equal(await page.evaluate(()=>window.saintBattle.intent),0);
    assert.deepEqual(errors,[]);
    console.log('PASS Sword Saint selection, practice, rear camera, actor-bound golden eyes and mobile controls');
  } finally {await page.close();}
}
