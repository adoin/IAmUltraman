import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {checkSweetheart} from './sweetheart-browser-check.mjs';
import {checkSwordHero} from './sword-browser-check.mjs';
import {checkWardenImpact} from './warden-browser-check.mjs';
import {checkBurnBuild} from './buff-browser-check.mjs';
import {checkBodyFollow} from './body-follow-check.mjs';

const artifactDir = process.env.BROWSER_ARTIFACT_DIR;
if (artifactDir) await mkdir(artifactDir,{recursive:true});
const browser = await chromium.launch({
  ...(process.env.CHROME_EXECUTABLE?{executablePath:process.env.CHROME_EXECUTABLE}:{channel:'chrome'}),
  headless:true,
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader',
    '--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'],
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
  await page.locator('#training-card[data-step="punch"]').waitFor();
  assert.ok(await page.locator('.combat-controls kbd:visible').count()>0);
  assert.equal(await page.locator('.motion-icon:visible').count(),0);
  await capture('training-desktop');
  await page.keyboard.press('2');
  await page.getByText('先练当前这一步。').waitFor();
  for(const [step,key] of [['punch','z'],['kick','v'],['guard','l'],['dodge','q'],['pulse','1'],['lance','2'],['burst','3'],['chain','4']]){
    await page.locator(`#training-card[data-step="${step}"]`).waitFor();
    if(step==='guard'){
      await page.keyboard.down(key);
      await page.locator('#training-card[data-step="dodge"]').waitFor();
      await page.keyboard.up(key);
    } else await page.keyboard.press(key);
  }
  await page.locator('#training-card').waitFor({state:'hidden'});
  assert.equal((await state()).status,'playing');
  assert.equal(await page.locator('#enemy-name').textContent(),'炭岩行者');
  await page.keyboard.press('2');
  await page.waitForFunction(()=>document.querySelector('#enemy-hp').value<100);
  await page.locator('#settings-open').click();
  await page.locator('#language input[value=en]').check();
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
  await page.keyboard.press('a');
  await page.waitForFunction(()=>window.browserCheckBattle.player.lane===-1);
  // Observe dodge and a lane request in the same input turn, even on a slow software renderer.
  const locked=await page.evaluate(()=>{
    const battle=window.browserCheckBattle;
    const key=code=>window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
    key('KeyE');
    const dodging=battle.dodging,destination=battle.destinationX;
    key('KeyD');
    return dodging && battle.destinationX===destination;
  });
  assert.ok(locked);
  await page.waitForFunction(()=>!window.browserCheckBattle.dodging);
  assert.equal(await page.evaluate(()=>window.browserCheckBattle.player.lane),-1);
  await page.keyboard.press('s');
  await page.waitForFunction(()=>window.browserCheckBattle.player.lane===0);
  await capture('battle-desktop');

  await page.setViewportSize({width:390,height:844});
  await page.reload();
  await waitForArena();
  assert.equal(await page.locator('#welcome-title').textContent(),'Rift Resonance');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await capture('landing-mobile');
  await page.locator('#start-keyboard').click();
  assert.equal(await page.locator('#training-card').isVisible(),false);
  for (const button of await page.locator('.combat-controls button:visible').all()) {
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
  await page.keyboard.press('1');
  await page.waitForFunction(()=>window.browserCheckBattle.enemies[0]?.hp===0&&!window.browserCheckBattle.action);
  await capture('next-auto-target');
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
  await page.keyboard.press('z');
  await page.waitForFunction(()=>document.querySelector('#feedback').textContent==='Out of range');
  assert.ok(await page.evaluate(async()=>{
    const {battle}=await import(document.querySelector('script[type=module]').src);
    return battle.enemies[2].hp===battle.enemies[2].maxHp;
  }));
  await page.evaluate(()=>{
    const {progression}=window.browserCheckBattle;
    progression.gainExperience(progression.goal);
  });
  await page.locator('#upgrade-dialog').waitFor({state:'visible'});
  await page.locator('#upgrade-dialog').waitFor({state:'hidden',timeout:16000});
  await page.getByText(/Random upgrade/).waitFor();

  await page.evaluate(()=>{
    const battle=window.browserCheckBattle;
    battle.action=null;
    // The upgrade countdown pauses regeneration. Give the close-range combo its three cells.
    battle.progression.capacitor.stored=battle.progression.maxCharge;
    battle.cooldowns.pulse=0;
    battle.cooldowns.burst=0;
    battle.enemies[2].x=0;
    battle.enemies[2].distance=2.8;
  });
  await page.locator('[data-action=pulse][aria-disabled=false]').waitFor();
  await page.keyboard.press('1');
  await page.waitForFunction(()=>window.browserCheckBattle.enemies[2].hp<window.browserCheckBattle.enemies[2].maxHp
    && !window.browserCheckBattle.action);
  assert.equal(await page.locator('[data-action=burst]').getAttribute('aria-disabled'),'false');
  if(await page.evaluate(()=>window.browserCheckBattle.enemies[2].hp>0)){
    await page.keyboard.press('3');
    await page.waitForFunction(()=>window.browserCheckBattle.enemies[2].hp===0);
  }
  await capture('close-burst');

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
  await page.waitForFunction(()=>document.querySelector('#enemy-name').textContent==='Granite Sovereign');
  await capture('final-boss');
  assert.deepEqual(errors,[]);
  console.log('PASS lane controls, dodge lock, close-range casting, automatic hits and desktop/mobile flow');
  await page.close();

  const motion=await browser.newPage({viewport:{width:390,height:844},permissions:['camera']});
  motion.setDefaultTimeout(30000);
  motion.on('pageerror',error=>errors.push(String(error)));
  await motion.addInitScript(()=>{
    const points=Array.from({length:33},()=>({x:0,y:0,z:0,visibility:.9,presence:.9}));
    const joints={0:[.50,.18],11:[.38,.28],12:[.62,.28],13:[.31,.43],14:[.69,.43],15:[.29,.59],16:[.71,.59],
      23:[.42,.56],24:[.58,.56],25:[.42,.74],26:[.58,.74],27:[.42,.94],28:[.58,.94]};
    for(const [index,[x,y]] of Object.entries(joints)) Object.assign(points[index],{x,y});
    window.motionFixture=points;
    window.motionFrames=0;
    const NativeWorker=window.Worker;
    window.Worker=new Proxy(NativeWorker,{
      construct(Worker,args){
        if(!String(args[0]).includes('pose-worker.js')) return new Worker(...args);
        return {
          terminate(){},
          postMessage(message){
            if(message.type==='init') queueMicrotask(()=>this.onmessage?.({data:{type:'ready',delegate:'CPU'}}));
            if(message.type==='prepare-hands') queueMicrotask(()=>this.onmessage?.({data:{type:'hands-ready'}}));
            if(message.type==='frame'){
              message.bitmap.close();
              window.motionFrames++;
              if(message.heroSelect){
                const candidates=window.pickFixture??[];
                queueMicrotask(()=>this.onmessage?.({data:{type:'result',heroSelect:true,epoch:message.epoch,
                  time:message.time,width:640,height:480,candidates}}));
                return;
              }
              queueMicrotask(()=>this.onmessage?.({data:{type:'result',epoch:message.epoch,time:message.time,
                width:640,height:480,points:window.motionFixture,worldPoints:window.motionWorld??null,
                handPoints:message.sword?window.swordHands??[]:[]}}));
            }
          },
        };
      },
    });
  });
  await motion.goto(process.env.GAME_URL||'http://127.0.0.1:4173');
  await motion.bringToFront();
  await motion.locator('#start-camera:enabled').click({timeout:60000});
  await motion.locator('#hero-hold').waitFor({state:'visible',timeout:60000});
  await motion.evaluate(()=>{window.pickFixture=[{category:'Open_Palm'}];});
  await motion.waitForFunction(()=>{
    if(!document.querySelector('input[value=sweetheart]').checked)return false;
    window.pickFixture=[];return true;
  });
  assert.equal(await motion.locator('#hud').isVisible(),false);
  await motion.locator('#cancel-pick').click();
  assert.equal(await motion.locator('#video').evaluate(el=>el.srcObject),null);
  await motion.locator('#start-camera').click();
  await motion.locator('#hero-hold').waitFor();
  await motion.evaluate(()=>{window.pickFixture=[{category:'Closed_Fist'}];});
  try {
    await motion.locator('#training-card[data-step="punch"]').waitFor({timeout:60000});
  } catch(error) {
    const state=await motion.evaluate(()=>({status:document.querySelector('#load-status').textContent,
      videoReady:document.querySelector('#video').readyState,frames:window.motionFrames,visibility:document.visibilityState}));
    throw new Error('Camera entry failed '+JSON.stringify({state,errors}),{cause:error});
  }
  await motion.waitForFunction(()=>window.motionFrames>=3);
  assert.equal(await motion.locator('.combat-controls kbd:visible').count(),0);
  assert.equal(await motion.locator('.combat-controls .motion-icon:visible').count(),11);
  if(artifactDir) await motion.screenshot({path:path.join(artifactDir,'training-motion-mobile.png')});
  const tutorialFrame=await motion.evaluate(()=>{
    Object.assign(window.motionFixture[15],{x:.37,y:.37,z:-.01});
    return window.motionFrames;
  });
  await motion.waitForFunction(previous=>window.motionFrames>=previous+3,tutorialFrame);
  await motion.evaluate(()=>Object.assign(window.motionFixture[15],{x:.30,y:.46,z:-.10}));
  await motion.locator('#training-card[data-step="kick"]').waitFor();
  await motion.locator('#training-skip').click();
  await motion.locator('#training-card').waitFor({state:'hidden'});
  await motion.setViewportSize({width:1280,height:800});
  const resetFrame=await motion.evaluate(()=>{
    Object.assign(window.motionFixture[15],{x:.29,y:.59,z:0});
    return window.motionFrames;
  });
  await motion.waitForFunction(previous=>window.motionFrames>=previous+3,resetFrame);
  const frame=await motion.evaluate(async()=>{
    const {battle}=await import(document.querySelector('script[type=module]').src);
    window.motionBattle=battle;
    battle.target.x=0;
    battle.target.distance=4.1;
    battle.target.readyAt=battle.target.staggerUntil=Infinity;
    Object.assign(window.motionFixture[15],{x:.37,y:.37,z:-.01});
    return window.motionFrames;
  });
  await motion.waitForFunction(previous=>window.motionFrames>=previous+3,frame);
  await motion.evaluate(()=>{
    for(const index of [0,11,12,13,14,15,16]) window.motionFixture[index].x+=.10;
    Object.assign(window.motionFixture[15],{x:.40,y:.46,z:-.10});
  });
  await motion.waitForFunction(()=>window.motionBattle.stats.hits===1);
  assert.equal(await motion.evaluate(()=>window.motionBattle.player.lane),0);
  await motion.evaluate(()=>{for(const point of window.motionFixture)point.x+=.17;});
  await motion.waitForFunction(()=>window.motionBattle.player.lane===-1);
  await motion.evaluate(()=>{window.motionFixture[0].x-=.08;});
  await motion.waitForFunction(()=>window.motionBattle.dodging);
  assert.equal(await motion.evaluate(()=>window.motionBattle.player.lane),-1);
  await motion.waitForFunction(()=>!window.motionBattle.dodging);
  assert.equal(await motion.evaluate(()=>window.motionBattle.player.lane),-1);
  const gatherFrame=await motion.evaluate(()=>{
    const b=window.motionBattle,points=window.motionFixture;
    b.spawnWave();
    for(const e of b.enemies){e.hp=0;e.deadAt=-2;}
    const frost=b.enemies.find(e=>e.kind==='frost-skipper');
    Object.assign(frost,{hp:200,maxHp:200,deadAt:null,x:b.player.x+.6,distance:2.7,arrivalAt:Infinity});
    const mid=(points[11].x+points[12].x)*.5;
    Object.assign(points[15],{x:mid-.025,y:.36,z:-.04});
    Object.assign(points[16],{x:mid+.025,y:.36,z:-.04});
    return window.motionFrames;
  });
  await motion.waitForFunction(n=>window.motionFrames>=n+4 && !document.querySelector('#seal-progress').hidden &&
    document.querySelector('#seal-progress').value===1,gatherFrame);
  await motion.evaluate(()=>{
    for(const i of [15,16]){window.motionFixture[i].x+=.27;window.motionFixture[i].y+=.05;}
  });
  await motion.waitForFunction(()=>window.motionBattle.enemies.find(e=>e.kind==='frost-skipper').hp<200);
  console.log('PASS offset two-hand camera cast hits the close Frost Skipper');
  assert.deepEqual(errors,[]);
  console.log('PASS camera practice, punch, body lane selection and head dodge returning to the same lane');
  await checkBodyFollow(motion,'warden',artifactDir);
  await motion.reload();
  await motion.locator('#start-camera:enabled').waitFor();
  await motion.locator('#start-camera').click();
  await motion.locator('#hero-hold').waitFor();
  await motion.evaluate(()=>{
    const points=Array.from({length:21},()=>({x:.5,y:.7,z:0}));
    for(const [i,x,fold] of [[5,.46,false],[9,.49,false],[13,.52,true],[17,.55,true]]){
      const ys=fold?[.60,.57,.61,.64]:[.60,.55,.51,.47];
      for(let j=0;j<4;j++)points[i+j]={x,y:ys[j],z:0};
    }
    window.pickFixture=[{points,category:'None'}];
  });
  await motion.waitForFunction(()=>document.querySelector('input[value="saint"]').checked &&
    document.querySelector('#landing').hidden===false);
  if(artifactDir)await motion.screenshot({path:path.join(artifactDir,'roster-gesture-preview.png')});
  const poseSword=async (joints,signs)=>{
    const before=await motion.evaluate(({joints,signs})=>{
      for(const [i,[x,y]] of joints.entries()) Object.assign(window.motionFixture[15+i],{x,y,z:-.03});
      window.swordHands=signs.flatMap((direction,i)=>{
        if(!direction)return [];
        const {x,y}=window.motionFixture[15+i];
        const hand=Array.from({length:21},()=>({x,y,z:0}));
        for(const [finger,offset,fold] of [[5,-.019,false],[9,-.007,false],[13,.005,true],[17,.017,true]]){
          const lengths=fold?[.050,.06,.046,.039]:[.05,.065,.08,.098];
          for(let j=0;j<4;j++)hand[finger+j]={x:x+offset,y:y+direction*lengths[j],z:0};
        }
        hand[4]={x:x+.002,y:y+direction*.042,z:0};
        return [hand];
      });
      return window.motionFrames;
    },{joints,signs});
    await motion.waitForFunction(n=>window.motionFrames>=n+2,before);
  };
  const step=async id=>{
    await motion.locator('#training-card[data-step="'+id+'"]').waitFor();
    console.log('PASS sword motion reached',id);
  };
  await step('fistBlade');
  const fistFrame=await motion.evaluate(()=>{
    Object.assign(window.motionFixture[15],{x:.37,y:.37,z:-.01});
    return window.motionFrames;
  });
  await motion.waitForFunction(n=>window.motionFrames>=n+3,fistFrame);
  await motion.evaluate(()=>Object.assign(window.motionFixture[15],{x:.30,y:.46,z:-.10}));
  await step('heelBlade');
  const heelFrame=await motion.evaluate(()=>{
    Object.assign(window.motionFixture[26],{x:.56,y:.65,z:-.067});
    Object.assign(window.motionFixture[28],{x:.57,y:.78,z:-.024});
    return window.motionFrames;
  });
  await motion.waitForFunction(n=>window.motionFrames>=n+3,heelFrame);
  await motion.evaluate(()=>Object.assign(window.motionFixture[28],{x:.57,y:.70,z:-.086}));
  await step('sweep');
  await poseSword([[.49,.38],[.68,.48]],[-1,0]);
  await poseSword([[.29,.38],[.68,.48]],[-1,0]);
  await step('cleave');
  await poseSword([[.40,.16],[.69,.53]],[-1,0]);
  await poseSword([[.4,.40],[.69,.53]],[-1,0]);
  await step('counter');
  await poseSword([[.44,.35],[.56,.40]],[-1,1]);
  await step('rain');
  await poseSword([[.40,.15],[.68,.48]],[-1,0]);
  await step('dodge');
  assert.deepEqual(errors,[]);
  console.log('PASS all four sword signs through the synthetic camera and hand-landmark path');
  await motion.locator('#training-skip').click();
  await checkBodyFollow(motion,'saint',artifactDir);
  await motion.reload();
  await motion.locator('#start-camera:enabled').click({timeout:60000});
  await motion.locator('#hero-hold').waitFor({timeout:60000});
  await motion.evaluate(()=>{window.pickFixture=[{category:'Open_Palm'}];});
  await motion.locator('#training-card[data-step=lift]').waitFor({timeout:60000});
  // Change poses inside the camera fixture on adjacent samples. A slow screenshot or
  // automation round trip must not turn a swipe into two unrelated static poses.
  const palmMotion=async(start,end,opened)=>{
    await motion.evaluate(({start,end,opened})=>{
      const install=joints=>{
        window.swordHands=[];
        for(const [i,[x,y]] of joints.entries()){
          Object.assign(window.motionFixture[15+i],{x,y,z:0});
          if(!opened.includes(i))continue;
          const hand=Array.from({length:21},()=>({x,y,z:0}));
          for(const [base,offset] of [[5,-.018],[9,-.006],[13,.006],[17,.018]]){
            for(let j=0;j<4;j++)hand[base+j]={x:x+offset,y:y-.026-.013*j,z:0};
          }
          hand[4]={x:x-.048,y:y-.024,z:0};window.swordHands.push(hand);
        }
      };
      install(start);
      const first=window.motionFrames;
      const next=()=>window.motionFrames>=first+4?install(end):requestAnimationFrame(next);
      requestAnimationFrame(next);
    },{start,end,opened});
  };
  await palmMotion([[.38,.52],[.67,.60]],[[.38,.31],[.67,.60]],[0]);
  await motion.locator('#training-card[data-step=push]').waitFor();
  await palmMotion([[.42,.40],[.67,.60]],[[.26,.40],[.67,.60]],[0]);
  await motion.locator('#training-card[data-step=gather]').waitFor();
  await palmMotion([[.25,.40],[.75,.40]],[[.46,.40],[.54,.40]],[0,1]);
  await motion.locator('#training-card[data-step=starfall]').waitFor();
  assert.equal(await motion.locator('#core-value').textContent(),'★★★');
  if(artifactDir)await motion.screenshot({path:path.join(artifactDir,'sweetheart-three-cores.png')});
  await palmMotion([[.37,.15],[.63,.15]],[[.37,.46],[.63,.46]],[0,1]);
  await motion.locator('#training-card[data-step=candyFist]').waitFor();
  assert.equal(await motion.locator('#core-value').textContent(),'☆☆☆');
  await motion.locator('#training-skip').click();
  await checkBodyFollow(motion,'sweetheart',artifactDir);
  assert.deepEqual(errors,[]);
  console.log('PASS open palm chooses Sweetheart, four camera spells, spend three candy');
  await motion.close();
  await checkSweetheart(browser,process.env.GAME_URL||'http://127.0.0.1:4173',artifactDir);
  await checkSwordHero(browser,process.env.GAME_URL||'http://127.0.0.1:4173',artifactDir);
  await checkWardenImpact(browser,process.env.GAME_URL||'http://127.0.0.1:4173',artifactDir);
  await checkBurnBuild(browser,process.env.GAME_URL||'http://127.0.0.1:4173',artifactDir);
} finally {
  await browser.close();
}
