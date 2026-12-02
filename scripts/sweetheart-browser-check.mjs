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
    const poses=await page.evaluate(()=>{
      const {battle,scene}=window.witchCheck;
      battle.start();const target=battle.target;
      Object.assign(target,{hp:1000,maxHp:1000,distance:6,arrivalAt:Infinity,readyAt:Infinity});
      const position=bone=>bone.getWorldPosition(bone.position.clone());
      const observations=[];
      for(const side of ['left','right'])for(const input of ['punch','kick']){
        const cast=battle.act(input,side,false,scene.autoTarget(input));
        const action=battle.action,j=scene.sweetheart.pose.joints[side==='right'?1:0];
        const rock=scene.effects.find(e=>e.root.name==='drawn-stone').root.children[0];
        const ground=rock.position.y;
        const release=input==='punch'?.19:.25;
        const angles=[];
        const sample=(to)=>{
          const delta=to-action.age;
          battle.update(delta);scene.render(delta,null,false);
          const knee=position(j.Shin);
          angles.push(position(j.Thigh).sub(knee).angleTo(position(j.Toe).sub(knee))*180/Math.PI);
        };
        sample(release*.51);sample(release+.001);
        const departure=rock.position.clone();
        const distanceToLimb=departure.distanceTo(position(input==='kick'?j.Toe:j.Palm));
        sample(action.impact-.03);
        const travel=departure.z-rock.position.z;
        const health=target.hp;
        sample(action.impact+.005);
        const fragments=scene.effects.some(e=>e.root.name==='stone-fragments');
        observations.push({cast,ground,travel,distanceToLimb,angles,fragments,hurt:target.hp<health,
          hover:scene.sweetheart.root.position.y,shadow:scene.playerShadow.position.y,input,side});
        battle.update(.8);scene.render(.8,null,false);
      }
      return observations;
    });
    for(const sample of poses){
      assert.ok(sample.cast && sample.hover-sample.shadow>.35 && sample.ground<.15);
      assert.ok(sample.distanceToLimb<.36 && sample.travel>1 && sample.fragments && sample.hurt,JSON.stringify(sample));
      if(sample.input==='kick'){
        assert.ok(sample.angles[0]<125 && sample.angles[1]>155,JSON.stringify(sample));
      }
    }
    assert.deepEqual(errors,[]);
    console.log('PASS Sweetheart keyboard spells, three visible sugar crystals, airborne left/right stone throws, knee extension and touch-button finisher');
  }finally{await page.close();}
}
