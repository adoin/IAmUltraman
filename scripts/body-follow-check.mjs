import assert from 'node:assert/strict';
import path from 'node:path';

// Runs inside the synthetic-camera session, through the same worker messages as live pose data.
export async function checkBodyFollow(page,hero,folder) {
  await page.evaluate(async hero=>{
    const {battle,scene}=await import(document.querySelector('script[type=module]').src);
    battle.practice=true;
    battle.enemies.forEach(e=>{e.attack=null;e.arrivalAt=Infinity;});
    window.bodyProbe={battle,root:hero==='saint'?scene.sword.actor:scene.warden.root};
    window.swordHands=[];
    window.setBodyFrame=(center,size,raised=true,legs=true)=>{
      const xyz={
        0:[0,.17,-.02],7:[.045,.18,0],8:[-.045,.18,0],
        11:[.10,.32,0],12:[-.10,.32,0],
        13:[.12,raised?.18:.46,0],15:[.13,raised?.055:.59,-.01],
        14:[-.13,.46,0],16:[-.15,.60,-.015],
        23:[.075,.54,0],24:[-.075,.54,0],
        25:[.09,raised?.55:.73,raised?-.15:0],27:[.10,raised?.69:.91,-.035],
        26:[-.09,.74,0],28:[-.10,.92,0]
      };
      const points=Array(33).fill(null),world=Array(33).fill(null);
      for(const [j,[x,y,z]] of Object.entries(xyz)){
        if(!legs && +j>=23)continue;
        points[j]={x:center+x*size,y:.5+(y-.5)*size,z:z*size,visibility:.99};
        world[j]={x,y:(y-.54)*.75,z,visibility:.99};
      }
      window.motionFixture=points;window.motionWorld=world;
    };
    window.boneVector=(from,to)=>{
      const a=window.bodyProbe.root.getObjectByName(from),b=window.bodyProbe.root.getObjectByName(to);
      const v=b.getWorldPosition(b.position.clone()).sub(a.getWorldPosition(a.position.clone())).normalize();
      return {x:v.x,y:v.y,z:v.z};
    };
    window.setBodyFrame(.5,1);
  },hero);
  await page.waitForFunction(()=>Math.abs(window.bodyProbe.battle.player.x)<.04 &&
    window.boneVector('UpperL','ForeL').y>.72 && window.boneVector('UpperR','ForeR').y<-.72 &&
    window.boneVector('ThighL','ShinL').z<-.64);
  if(folder)await page.screenshot({path:path.join(folder,hero+'-live-pose.png')});
  await page.evaluate(()=>window.setBodyFrame(.59,1,false));
  await page.waitForFunction(()=>Math.abs(window.bodyProbe.battle.player.x+5.3*.09/.38)<.04 &&
    window.boneVector('UpperL','ForeL').y<-.75);
  const first=await page.evaluate(()=>window.bodyProbe.battle.player.x);
  const since=await page.evaluate(()=>{window.setBodyFrame(.59,.60,false);return window.motionFrames;});
  await page.waitForFunction(n=>window.motionFrames>=n+5,since);
  assert.ok(Math.abs(first-await page.evaluate(()=>window.bodyProbe.battle.player.x))<.055);
  await page.evaluate(()=>window.setBodyFrame(.96,.6,false,false));
  await page.waitForFunction(()=>window.bodyProbe.battle.player.x===-5.3);
  const lost=await page.evaluate(()=>{window.motionFixture=null;window.motionWorld=null;return window.motionFrames;});
  await page.waitForFunction(n=>window.motionFrames>=n+6,lost);
  assert.equal(await page.evaluate(()=>window.bodyProbe.battle.player.x),-5.3);
  await page.evaluate(()=>window.setBodyFrame(.25,1.13,false));
  await page.waitForFunction(()=>window.bodyProbe.battle.player.x>-5.2 && window.bodyProbe.battle.player.x<0);
  await page.waitForFunction(()=>Math.abs(window.bodyProbe.battle.player.x-5.3*.25/.38)<.04);
  assert.equal(await page.locator('#reticle').count(),0);
  console.log('PASS',hero,'live arm and leg rotations, continuous X, depth change, exit and re-entry');
}
