import {BattleEngine,MOVES,SWORD_MOVES,PALM_MOVES,WAVES,heroMove} from './combat.js';
import {BattleScene} from './scene.js';
import {GestureRecognizer} from './gestures.js';
import {PoseService} from './pose-service.js';
import {GameAudio} from './game-audio.js';
import {initLanguageUI,t} from './i18n.js';
import {DRAFT_TIME,CHARGE_COST,upgradeValues} from './progression.js';
import {UpgradeGestureHold} from './upgrade-gestures.js';
import {HeroPickHold,heroGesture} from './hero-pick.js';
import {drawMotionIcons} from './motion-icons.js';
import {TRAINING_STEPS,SWORD_TRAINING,PALM_TRAINING,drawTrainingPose} from './training.js';
import {swordHand} from './sword-gestures.js';

const $ = id => document.getElementById(id);
const video = $('video');
const recognizer = new GestureRecognizer();
const audio = new GameAudio();
const keys = new Set();
const pointers = new Map();
const moveButtons = [...document.querySelectorAll('[data-action]')];
const laneButtons = [...document.querySelectorAll('[data-lane]')];
const dodgeButtons = [...document.querySelectorAll('[data-dodge]')];
const upgradeButtons = [...document.querySelectorAll('[data-upgrade]')];
const handHold = new UpgradeGestureHold();
const keyMoves = {
  KeyZ:['punch','left'], KeyX:['punch','right'], KeyC:['kick','left'], KeyV:['kick','right'],
  Digit1:['pulse'],Digit2:['lance'],Digit3:['burst'],Digit4:['chain'],
  KeyJ:['pulse'],KeyU:['lance'],KeyK:['burst'],KeyO:['chain'],
};
const laneKeys = {KeyA:-1,KeyS:0,KeyD:1};
const dodgeKeys = {KeyQ:-1,KeyE:1};
export let scene;
let mode = 'keyboard';
let loaded = false;
let entering = false;
let picking=false;
const pickHold=new HeroPickHold();
let pickState=null;
let status = 'loading';
let manualPause = false;
let tracking = null;
let trackingAt = 0;
let lastFrame = 0;
let videoTime = -1;
let epoch = 0;
let started = false;
let stream = null;
let videoUrl = null;
let slideSide = 'left';
let transient = null;
let hitUntil = 0;
let firstFrame;
let loadPending = null;
let heldChoice = {index:-1,progress:0};
let pickupNotice = null;
let training = null;
let trainingSteps=TRAINING_STEPS;
const TRAINING_PREFIX = 'rift-training-v1-';

function actAt(kind,side,prepared=false,direction=0) {
  if (!battle.active || !scene) return false;
  kind=heroMove(battle.hero,kind);
  if(kind==='starfall' && !battle.cores){transient={key:'needCore',until:battle.time+1};return false;}
  if (kind==='rain' && battle.intent===0) {
    transient={key:'needIntent',until:battle.time+1};
    return false;
  }
  if (training) {
    if (training.passedAt!==null) return false;
    if (trainingSteps[training.index].id!==kind) {
      training.tryCurrent = true;
      return false;
    }
  }
  return battle.act(kind,side,prepared,{...scene.autoTarget(kind),direction});
}

export const battle = new BattleEngine(event => {
  scene?.event(event);
  const {type,action,outcome,damage,critical,key,item,source} = event;
  if (type==='wave') scene?.syncEnemies();
  if (type==='dodge-start') audio.play('dodge');
  if (type==='action' && (MOVES[action.kind].sword || MOVES[action.kind].gravity)) audio.play(action.kind);
  if (type==='action' && (action.kind==='punch' || action.kind==='kick')) audio.play(action.kind);
  if (type==='launch' && !MOVES[action.kind].basic) audio.play(action.kind+'Launch');
  if (type==='hit') {
    if (!MOVES[action.kind].sword && (!MOVES[action.kind].gravity || MOVES[action.kind].basic)) audio.impact(action,critical);
    else if (action.kind!=='rain'||action.fallen%5===1) audio.play('hit');
  }
  if (['kill','telegraph','cleared'].includes(type)) audio.play(type);
  if (type==='hit') {
    if (training) {
      passTrainingStep(action.kind);
      return;
    }
    if (critical && battle.time>=(action.nextCritSound??0)) {
      audio.play('critical');action.nextCritSound=battle.time+.24;
    }
    if (critical || event.forceBreak || transient?.key!=='critical' || transient.until-battle.time<.38) {
      transient = critical || event.forceBreak ? {key:critical?'critical':'forceBreak',suffix:' −'+damage,until:battle.time+.7} :
        {raw:'−'+damage,until:battle.time+.45};
    }
  } else if (type==='charge-short') {
    transient = {key:'chargeShort',until:battle.time+.65};
  } else if (type==='upgrade-open') {
    releaseInputs();
    handHold.reset();
    heldChoice = {index:-1,progress:0};
  } else if (type==='upgrade') {
    // Restore combat focus in the same input turn as the selection.
    updateUpgrade();
    audio.play('upgrade');
    transient = {key:source==='timeout'?'upgradeTimeout':'upgradeChosen',detail:key,until:battle.time+1.7};
  } else if (type==='pickup') {
    audio.play('pickup');
    const names = {experience:'pickupExperience',ward:'pickupWard',coil:'pickupCoil',cell:'pickupCell',repair:'pickupRepair'};
    pickupNotice = {key:names[item.kind],suffix:item.kind==='experience'?' +'+item.value:'',until:battle.time+1.05};
  } else if (type==='miss') {
    transient = {key:action.target?'miss':'missAim',until:battle.time+.55};
  } else if (type==='wave-clear') {
    transient = {key:'clear',until:battle.time+1.22};
  } else if (type==='interrupt') {
    transient = {key:'interrupt',until:battle.time+.59};
  } else if (type==='defense' && outcome!=='practice' && outcome!=='protected') {
    transient = {key:outcome,until:battle.time+.68};
    if (outcome==='damage') hitUntil=battle.time+.26;
    audio.play(outcome);
  } else if (type==='cleared' || type==='down') {
    releaseInputs();
    $('restart').dataset.copy=mode==='camera'?'motionAgain':'again';
    stopMedia();
    $('hud').hidden = true;
    $('pause').hidden = true;
    $('results').hidden = false;
    updateResult();
    $('restart').focus();
  }
});

const pose = new PoseService({
  onError:() => {
    if ((!started && !picking) || mode==='keyboard') return;
    stopMedia('cameraLost');
  },
  onResult(data) {
    if (data.epoch!==epoch || mode==='keyboard') return;
    if(data.heroSelect){
      if(!picking || document.hidden || !document.hasFocus() || $('settings').open || $('guide').open)return;
      pickState=pickHold.update(heroGesture(data.candidates,data.width,data.height),data.time);
      if(pickState.preview && battle.hero!==pickState.preview)
        selectHero(pickState.preview);
      if(pickState.confirm)enterBattle();
      return;
    }
    if (data.draftId!==undefined) {
      if (battle.progression.draft?.id!==data.draftId || battle.paused) return;
      heldChoice = handHold.update(data.gesture,data.time);
      if (heldChoice.progress===1) battle.progression.choose(heldChoice.index,'gesture');
      return;
    }
    if (!battle.active) return;
    trackingAt = performance.now();
    const previous = tracking;
    const signs=battle.hero==='warden'?null:(data.handPoints??[]).map((points,i)=>{
      const shape=swordHand(points,data.width,data.height);
      if(shape && data.handCategories?.[i]==='Open_Palm')shape.palm=true;
      return shape;
    });
    const allowRain=battle.intent>0 && battle.cooldown('rain')===0 && (!training || trainingSteps[training.index].id==='rain');
    tracking = recognizer.update(data.points,data.time,data.width,data.height,signs,allowRain,data.worldPoints,battle.hero);
    if (tracking.dodge && (!training || trainingSteps[training.index].id==='dodge')) requestDodge(tracking.dodge);
    battle.followCamera(tracking.horizontal);
    if (tracking.armed && !previous?.armed) audio.play('seal');
    setDefense();
    if (!tracking.action) return;
    if (!actAt(tracking.action,tracking.side,true,tracking.direction)) {
      if (MOVES[tracking.action].cooldown && battle.cooldown(tracking.action)>0) {
        transient = {raw:t(tracking.action)+' '+battle.cooldown(tracking.action).toFixed(1)+'s',until:battle.time+.6};
      }
    }
  },
});

function setText(element,text) {
  if (element.textContent!==text) element.textContent = text;
}
function setStatus(next) {
  status = next;
  setText($('load-status'),t(next));
}
function updateResult() {
  setText($('restart'),t($('restart').disabled?'cameraLoading':$('restart').dataset.copy));
  setText($('result-title'),t(battle.status));
  setText($('result-stats'),`${t('wave')} ${battle.wave}　 ${t('level')} ${battle.progression.level}　 ${t('kills')} ${battle.stats.kills}`);
}
function setInputMode(source) {
  mode=source;
  const motion=mode!=='keyboard';
  $('arena').classList.toggle('motion-input',motion);
  const help=$('move-help');
  help.dataset.copy=motion?'motionMove':'moveHelp';
  setText(help,t(help.dataset.copy));
}

function showPreview() {
  $('preview').hidden = mode==='keyboard' || !(started||picking) || !$('show-preview').checked;
}

function selectHero(hero) {
  battle.hero=['saint','sweetheart'].includes(hero)?hero:'warden';
  const saint=battle.hero==='saint', witch=battle.hero==='sweetheart';
  trainingSteps=witch?PALM_TRAINING:saint?SWORD_TRAINING:TRAINING_STEPS;
  document.querySelector('input[name="hero"][value="'+battle.hero+'"]').checked=true;
  $('guard-control').hidden=saint||witch;
  $('capacitor').hidden=saint||witch;
  document.querySelector('.ranged-controls').hidden=saint||witch;
  document.querySelector('.sword-controls').hidden=!saint;
  document.querySelector('.sword-guide').hidden=!saint;
  document.querySelector('.palm-guide').hidden=!witch;
  document.querySelector('.palm-controls').hidden=!witch;
  $('sugar-cores').hidden=!witch;
  for (const row of document.querySelectorAll('.guide-list:first-of-type > div')) {
    const key=row.querySelector('dt').dataset.copy;
    row.hidden=(saint||witch) && !['move','autoTarget','loot','dodge'].includes(key);
  }
  const lead=document.querySelector('.lead');
  lead.dataset.copy=witch?'witchLead':saint?'saintLead':'lead';
  setText(lead,t(lead.dataset.copy));
  const cameraHelp=document.querySelector('#guide .status');
  cameraHelp.dataset.copy=witch?'palmHelp':saint?'swordCameraHelp':'cameraHelp';
  setText(cameraHelp,t(cameraHelp.dataset.copy));
  $('intent').hidden=!saint;
  $('game').style.setProperty('--warden-alpha',saint||witch?'.34':'1');
  $('game').style.setProperty('--saint-alpha',saint?'1':'.34');
  $('game').style.setProperty('--sweetheart-alpha',witch?'1':'.34');
  try{localStorage.setItem('rift-hero',battle.hero);}catch{}
}

function setPicking(on){
  picking=on;pickHold.reset();pickState=null;
  $('cancel-pick').hidden=!on;
  $('start-camera').dataset.copy=on?'pickPlay':'camera';
  setText($('start-camera'),t($('start-camera').dataset.copy));
  $('hero-hold').hidden=true;
  $('arena').classList.toggle('picking',on);
  showPreview();
}

function updateHUD() {
  updateUpgrade();
  updateTraining();
  setText($('guide-hero'),t(battle.hero));
  $('training-replay').hidden = !loaded || battle.status==='playing';
  if(picking){
    const help=pose.hands==='error'?'pickFallback':pose.hands!=='ready'?'swordHandWait':
      pickState?.preview?'pickConfirm':'pickGesture';
    setText($('load-status'),t(help));
    $('hero-hold').hidden=pose.hands!=='ready';
    $('hero-hold').value=pickState?.progress??0;
  }else setText($('load-status'),t(status));
  if (!$('results').hidden) updateResult();
  setText($('pause'),t(manualPause?'resume':'pause'));
  if ($('hud').hidden) return;
  const target = scene?.selection;
  const enemyAttacker = battle.enemies.find(enemy => enemy.attack);
  const alive = battle.enemies.filter(enemy => enemy.hp>0).length;
  const progress = battle.progression;
  if(battle.hero==='sweetheart')setText($('core-value'),'★'.repeat(battle.cores)+'☆'.repeat(3-battle.cores));
  if (battle.hero==='saint') {
    setText($('intent-value'),battle.intent+' / 10');
    $('intent').style.setProperty('--fill',battle.intent*10+'%');
  }
  $('hp').value = battle.hp;
  if(progress.capacitor){
    $('charge').max=progress.maxCharge;
    $('charge').value=progress.capacitor.stored;
    $('capacitor').style.setProperty('--cell',100/progress.maxCharge+'%');
    setText($('charge-value'),Math.floor(progress.capacitor.stored)+' / '+progress.maxCharge);
  }
  $('xp').max = progress.goal;
  $('xp').value = progress.experience;
  setText($('hp-value'),Math.ceil(battle.hp)+(progress.barrier?' ◇'+progress.barrier:''));
  setText($('level-label'),t('level')+' '+progress.level);
  setText($('xp-value'),progress.experience+' / '+progress.goal);
  setText($('wave'),training ? t('training') : battle.wave>WAVES.length ? `${t('endless')} · ${t('wave')} ${battle.wave}` :
    `${t('wave')} ${battle.wave} / ${WAVES.length}`);
  setText($('enemy-name'),training ? t('trainingTarget') : target?t(target.kind)+(target.enraged?' · '+t('bossFrenzy'):''):t('clear'));
  $('enemy-hp').value = target ? target.hp/target.maxHp*100 : 0;
  setText($('remaining'),training?'':`${t('remaining')} ${alive}`);
  $('burn-stacks').hidden=!target?.burn;
  if(target?.burn)setText($('burn-stacks'),t('ember')+' ×'+target.burn.stacks);
  $('threat').hidden = !enemyAttacker;
  if (enemyAttacker) {
    const attack=enemyAttacker.attack;
    const remaining=attack.phase==='windup'?attack.windup-attack.age+attack.travel:attack.travel-attack.age;
    const imminent=remaining<=.44;
    $('threat').dataset.imminent=String(imminent);
    const response={warden:'evadeNow',saint:'evadeCounter',sweetheart:'evadeOnly'}[battle.hero];
    const warning=t(attack.kind)+(imminent?' · '+t(response):'');
    setText($('threat'),alive>1 ? t(enemyAttacker.kind)+' · '+warning : warning);
  }
  $('feedback').hidden = !transient || transient.until<=battle.time;
  if (!$('feedback').hidden) setText($('feedback'),transient.raw??
    t(transient.key)+(transient.detail?' · '+t(transient.detail):transient.suffix??''));
  $('pickup-feed').hidden = !pickupNotice || pickupNotice.until<=battle.time;
  if (!$('pickup-feed').hidden) setText($('pickup-feed'),t(pickupNotice.key)+pickupNotice.suffix);
  $('hit-veil').hidden = hitUntil<=battle.time;
  $('pose-status').hidden = !!training || mode==='keyboard' && !tracking;
  if (!$('pose-status').hidden) {
    const message = battle.hero==='sweetheart' ? t(pose.hands==='error'?'palmError':pose.hands!=='ready'?'swordHandWait':tracking?.palmReady?'palmReady':'palmHelp') : battle.hero==='saint' ? t(pose.hands==='error'?'swordHandError':pose.hands!=='ready'?'swordHandWait':tracking?.swordReady?'swordReady':'saintStance') :
      tracking?.armed ? t(tracking.seal)+' · '+t('castReady') :
      tracking?.seal ? t(tracking.seal) :
      t(tracking?.tracking ? tracking.legs?'tracking':'fullBody':'findBody');
    setText($('pose-label'),message);
    $('seal-progress').hidden = !tracking?.seal;
    $('seal-progress').value = tracking?.charge??0;
  }

  for (const button of moveButtons) {
    const kind = heroMove(battle.hero,button.dataset.action);
    const left = battle.cooldown(kind);
    const anotherStep = training && (trainingSteps[training.index].id!==kind || training.passedAt!==null);
    const cost = CHARGE_COST[kind]??0;
    button.setAttribute('aria-disabled',String(!battle.active||left>0||!!anotherStep||cost>(progress.capacitor?.stored??0)||kind==='rain'&&!battle.intent||kind==='starfall'&&!battle.cores));
    button.classList.toggle('training-control',!!training&&!anotherStep);
    const display = button.querySelector('small');
    if (display) setText(display,left>0?left.toFixed(1)+'s':kind==='rain'?battle.intent+' × 10':kind==='starfall'?battle.cores+' ★':cost?cost+' '+t('cellUnit'):'');
  }
  for (const button of laneButtons) {
    button.hidden=mode!=='keyboard';
    button.setAttribute('aria-pressed',String(Number(button.dataset.lane)===battle.player.lane));
    button.setAttribute('aria-disabled',String(!!training||!battle.active||battle.dodging));
  }
  for (const button of dodgeButtons) {
    const practicing = training && trainingSteps[training.index].id==='dodge' && training.passedAt===null;
    button.classList.toggle('training-control',!!practicing);
    button.setAttribute('aria-disabled',String(!battle.active||battle.time<battle.dodgeReadyAt||!!training&&!practicing));
  }
}

function trainingGroup() { return (battle.hero==='warden'?'':battle.hero+'-')+(mode==='keyboard'?'keyboard':'motion'); }

function trainingCompleted(group) {
  try {return localStorage.getItem(TRAINING_PREFIX+group)==='done';} catch {return false;}
}

function prepareTrainingStep() {
  const step = trainingSteps[training.index];
  releaseInputs();
  battle.setTrainingDistance(step.distance);
  if(step.id==='starfall')battle.cores=Math.max(1,battle.cores);
  if (step.id==='rain') battle.intent=Math.max(1,battle.intent);
  training.passedAt = null;
  training.tryCurrent = false;
  training.guardTime = 0;
  drawTrainingPose($('training-prepare'),step.id,false);
  drawTrainingPose($('training-release'),step.id,true);
}

function passTrainingStep(kind) {
  if (!training || training.passedAt!==null || trainingSteps[training.index].id!==kind) return;
  training.passedAt = battle.time;
  audio.play('pickup');
}

function updateTraining() {
  $('arena').classList.toggle('training-mode',!!training);
  $('training-card').hidden = !training;
  $('guard-control').classList.toggle('training-control',!!training&&
    trainingSteps[training.index].id==='guard'&&training.passedAt===null);
  if (!training) return;
  const step = trainingSteps[training.index];
  $('training-card').dataset.step = step.id;
  setText($('training-progress'),`${training.index+1} / ${trainingSteps.length}`);
  setText($('training-title'),t(step.title));
  const motion = mode!=='keyboard';
  const hands = tracking?.limbs && Object.values(tracking.limbs).filter(limb=>limb.hand).length;
  const bodyVisible = tracking?.tracking &&
    (step.id==='dodge'?tracking.head:['kick','heelBlade','candyHeel'].includes(step.id)?tracking.legs:hands>=(['punch','fistBlade','candyFist','lift','push','sweep','cleave','rain'].includes(step.id)?1:2));
  $('training-diagrams').hidden = !motion;
  const key = training.passedAt!==null?'trainPassed':
    motion&&!bodyVisible?(step.id==='dodge'?'trainSeeHead':['kick','heelBlade','candyHeel'].includes(step.id)?'trainSeeLegs':'trainSeeArms'):
      motion&&PALM_MOVES.includes(step.id) && !tracking?.palmReady ? (pose.hands==='error'?'palmError':pose.hands!=='ready'?'swordHandWait':'palmHelp') :
      motion&&SWORD_MOVES.includes(step.id) && !tracking?.swordReady ?
        (pose.hands==='error'?'swordHandError':pose.hands!=='ready'?'swordHandWait':'swordWaiting'):
      motion&&tracking?.armed&&tracking.seal===step.id?'castReady':
        training.tryCurrent?'trainFocus':motion?(step.id==='guard'?'trainSteady':step.id==='dodge'?'trainDodgeWait':'trainWaiting'):'trainLocked';
  setText($('training-hint'),motion?t(step.hint):t(step.id==='guard'?'trainHoldKey':'trainPressKey')+' '+step.keys);
  setText($('training-state'),t(key));
  setText($('training-release-label'),t(step.id==='guard'?'trainHold':'trainRelease'));
}

function advanceTraining(dt) {
  if (!training || !battle.active) return;
  if (trainingSteps[training.index].id==='counter' && training.passedAt===null && battle.counterUntil>battle.time &&
      battle.counterUntil-battle.time<.8) {
    battle.resolveAttack(battle.target,{kind:'shot',lane:battle.player.lane});
  }
  if (trainingSteps[training.index].id==='guard') {
    training.guardTime = battle.guard ? training.guardTime+dt : 0;
    if (training.guardTime>=.3) passTrainingStep('guard');
  }
  if (training.passedAt===null || battle.time-training.passedAt<.68) return;
  training.index++;
  if (training.index===trainingSteps.length) finishTraining();
  else prepareTrainingStep();
}

function finishTraining() {
  if (!training) return;
  try {localStorage.setItem(TRAINING_PREFIX+training.group,'done');} catch {}
  releaseInputs();
  enterBattle({skipTraining:true});
}

function updateUpgrade() {
  const dialog = $('upgrade-dialog');
  const draft = battle.status==='playing' && battle.progression.draft;
  if (!draft) {
    if (dialog.open) {
      dialog.close();
      if (battle.active) $('game').focus();
    }
    return;
  }
  const {remaining,options} = draft;
  setText($('upgrade-title'),t('upgradeTitle')+' · '+t('level')+' '+draft.id);
  setText($('upgrade-clock'),Math.ceil(remaining)+'s');
  $('upgrade-timer').max = DRAFT_TIME;
  $('upgrade-timer').value = remaining;
  for (const [index,button] of upgradeButtons.entries()) {
    const key = options[index];
    const rank = battle.progression.ranks[key]+1;
    setText(button.querySelector('strong'),t(key)+' '+rank);
    const values=upgradeValues(key,rank);
    setText(button.querySelector('small'),t(key+'Help').replace(/\{(\w+)\}/g,(_,name)=>values[name]));
    button.dataset.gesture = String(heldChoice.index===index);
  }
  setText($('upgrade-input'),t(mode==='keyboard'?'upgradeKeys':pose.hands==='error'?'upgradeTap':
    pose.hands==='ready'?'upgradeGesture':'upgradeLoading'));
  $('upgrade-hold').hidden = heldChoice.index<0;
  $('upgrade-hold').value = heldChoice.progress;
  if (!dialog.open) {
    dialog.showModal();
    $('upgrade-title').focus();
  }
}

function setDefense() {
  const guard = keys.has('KeyL')||pointers.size>0||!!tracking?.guard;
  battle.setDefense(battle.hero==='warden' && guard && (!training||trainingSteps[training.index].id==='guard'));
}

function requestDodge(direction) {
  if (training && (trainingSteps[training.index].id!=='dodge'||training.passedAt!==null)) return;
  if (battle.dodge(direction)) passTrainingStep('dodge');
}

function releaseInputs() {
  keys.clear();
  pointers.clear();
  tracking = null;
  recognizer.reset();
  battle.guardHeld = false;
  battle.guardQueued = false;
  battle.dropGuard();
  battle.dodgeDirection = 0;
}

function syncPause() {
  $('arena').classList.toggle('is-paused',manualPause && battle.status==='playing');
  $('hud').inert=manualPause;
  battle.paused = manualPause || $('guide').open || $('settings').open;
  if(picking){pickHold.reset();pickState=null;}
  if (battle.paused) releaseInputs();
  updateHUD();
}

function stopMedia(message) {
  const wasPicking=picking;
  setPicking(false);
  epoch++;
  stream?.getTracks().forEach(track => track.stop());
  stream = null;
  video.pause();
  video.loop = false;
  video.srcObject = null;
  video.removeAttribute('src');
  if (videoUrl) URL.revokeObjectURL(videoUrl);
  videoUrl = null;
  setInputMode('keyboard');
  releaseInputs();
  showPreview();
  if(wasPicking)setStatus(message??'pickEnable');
  if (message && started && battle.status==='playing') {
    transient = {key:message,until:battle.time+2.5};
  }
}

function enterBattle({forceTraining=false,skipTraining=false}={}) {
  setPicking(false);
  $('arena').classList.remove('choosing');
  started = true;
  manualPause = false;
  trackingAt = performance.now();
  videoTime = -1;
  transient = null;
  pickupNotice = null;
  hitUntil = 0;
  $('landing').hidden = true;
  $('results').hidden = true;
  $('restart-status').hidden = true;
  $('hud').hidden = false;
  $('pause').hidden = false;
  const group = trainingGroup();
  training = !skipTraining && (forceTraining || !trainingCompleted(group)) ? {index:0,group} : null;
  const carry=skipTraining && mode!=='keyboard'?{x:battle.player.x,destinationX:battle.destinationX}:{};
  battle.start({training:!!training,...carry});
  if (training) prepareTrainingStep();
  syncPause();
  showPreview();
  $(training?'training-title':'game').focus();
}

async function playWithMedia(source,file,forceTraining=false) {
  if (!loaded || entering) return;
  entering = true;
  document.querySelector('.hero-select').disabled=true;
  $('start-camera').disabled = true;
  $('start-keyboard').disabled = true;
  setStatus('cameraLoading');
  audio.unlock().catch(()=>{});
  stopMedia();
  const session = epoch;
  try {
    if (source==='camera') {
      const width=960;
      const device = await navigator.mediaDevices.getUserMedia({video:{width:{ideal:width},height:{ideal:width*.75},facingMode:'user'},audio:false});
      if (session!==epoch) {
        device.getTracks().forEach(track=>track.stop());
        return;
      }
      stream = device;
      video.srcObject = stream;
      for (const track of stream.getVideoTracks()) track.onended = () => {
        if (session===epoch) stopMedia('cameraLost');
      };
    } else {
      video.loop = true;
      videoUrl = URL.createObjectURL(file);
      video.src = videoUrl;
    }
    await Promise.all([pose.preload(),video.play()]);
    if (session!==epoch) return;
    setInputMode(source);
    pose.prepareHands();
    if ($('settings').open) $('settings').close();
    if(source==='camera' && !forceTraining && !started){
      videoTime=-1;setPicking(true);
    }else enterBattle({forceTraining});
  } catch {
    if (session===epoch) {
      stopMedia();
      setStatus('cameraError');
      if (started && battle.status==='playing') {
        transient = {key:'cameraError',until:battle.time+2.5};
        if ($('settings').open) $('settings').close();
      }
    }
  } finally {
    entering = false;
    document.querySelector('.hero-select').disabled=false;
    $('start-camera').disabled = !loaded || !navigator.mediaDevices?.getUserMedia;
    $('start-keyboard').disabled = !loaded;
    if(picking)$('start-camera').focus({preventScroll:true});
  }
}

async function sendVideoFrame(now) {
  const draftId = battle.progression.draft?.id;
  const inPicker=picking;
  const canTrack = inPicker ? !document.hidden && document.hasFocus() && !battle.paused && pose.hands==='ready' :
    battle.active || (draftId!==undefined && !battle.paused && pose.hands==='ready');
  if (mode==='keyboard' || !canTrack || !pose.ready || pose.busy ||
    now-lastFrame<55 || video.readyState<2 || video.currentTime===videoTime) return;
  const session = epoch;
  videoTime = video.currentTime;
  lastFrame = now;
  const scale = Math.min(1,(inPicker||battle.hero!=='warden'?960:640)/Math.max(video.videoWidth,video.videoHeight));
  try {
    const bitmap = await createImageBitmap(video,{
      resizeWidth:Math.max(1,Math.round(video.videoWidth*scale)),
      resizeHeight:Math.max(1,Math.round(video.videoHeight*scale)),
    });
    if (session===epoch && inPicker===picking && !battle.paused && (inPicker||battle.status==='playing') &&
        draftId===battle.progression.draft?.id) pose.sendFrame(bitmap,now,session,draftId,battle.hero!=='warden',inPicker);
    else bitmap.close();
  } catch {
    if (session===epoch) stopMedia('cameraLost');
  }
}

async function load() {
  try {
    if (!scene) scene = new BattleScene($('game'),battle);
  } catch {
    setStatus('graphicsError');
    return;
  }
  setStatus('loading');
  $('retry').hidden = true;
  try {
    await scene.loadAssets();
    loaded = true;
    $('start-keyboard').disabled = false;
    $('start-camera').disabled = !navigator.mediaDevices?.getUserMedia;
    $('training-camera').disabled = $('start-camera').disabled;
    setStatus(navigator.mediaDevices?.getUserMedia?'pickEnable':'ready');
  } catch {
    setStatus('loadError');
    $('retry').hidden = false;
  }
}

function keyboardStart(forceTraining=false) {
  if (!loaded) return;
  stopMedia();
  audio.unlock().catch(()=>{});
  enterBattle({forceTraining});
}

$('retry').addEventListener('click',() => {
  if (loadPending) return;
  loadPending = load().finally(()=>{loadPending=null;});
});
$('start-keyboard').addEventListener('click',()=>keyboardStart());
$('start-camera').addEventListener('click',() => picking?enterBattle():playWithMedia('camera'));
$('cancel-pick').addEventListener('click',()=>{stopMedia();$('start-camera').focus();});
$('restart').addEventListener('click',async()=>{
  if($('restart').dataset.copy!=='motionAgain')return keyboardStart();
  $('restart').disabled=true;
  $('home').disabled=true;
  setText($('restart'),t('cameraLoading'));
  await playWithMedia('camera');
  $('restart').disabled=false;
  $('home').disabled=false;
  if(!$('results').hidden){
    $('restart').dataset.copy='again';
    setText($('restart'),t('again'));
    $('restart-status').hidden=false;
  }
});
$('training-skip').addEventListener('click',finishTraining);
$('training-keyboard').addEventListener('click',()=>{
  $('guide').close();
  keyboardStart(true);
});
$('training-camera').addEventListener('click',()=>{
  $('guide').close();
  if(picking)enterBattle({forceTraining:true});
  else playWithMedia('camera',undefined,true);
});
$('home').addEventListener('click',() => {
  started = false;
  stopMedia();
  battle.reset();
  scene?.syncEnemies();
  $('results').hidden = true;
  $('landing').hidden = false;
  $('arena').classList.add('choosing');
  setStatus('pickEnable');
  $('start-keyboard').focus();
});

for (const id of ['guide','settings']) {
  const dialog = $(id);
  $(id+'-open').addEventListener('click',() => {
    dialog.showModal();
    dialog.querySelector('.panel-scroll').scrollTop=0;
    syncPause();
  });
  dialog.addEventListener('close',syncPause);
}
$('difficulty').addEventListener('change',event => {battle.difficulty=event.target.value;});
$('practice').addEventListener('change',event => {battle.practice=event.target.checked;});
$('lenient').addEventListener('change',event => {
  recognizer.mode=event.target.checked?'forgiving':'precision';
  recognizer.reset();
});
$('sound').addEventListener('change',event => {
  audio.enabled=event.target.checked;
  audio.unlock().catch(()=>{});
});
$('show-preview').addEventListener('change',showPreview);
$('recenter').addEventListener('click',() => {
  recognizer.reset();
  tracking = null;
  setDefense();
});
$('upload').addEventListener('change',event => {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (file) playWithMedia('video',file);
});

function pauseBattle() {
  if (battle.status!=='playing') return;
  manualPause = !manualPause;
  syncPause();
  (manualPause?$('pause'):$('game')).focus({preventScroll:true});
}
$('pause').addEventListener('click',pauseBattle);
$('upgrade-dialog').addEventListener('cancel',event=>event.preventDefault());
for (const button of upgradeButtons) {
  button.addEventListener('click',()=>battle.progression.choose(Number(button.dataset.upgrade)));
}
$('game').addEventListener('click',event => {
  if (event.pointerType==='touch') return;
  if (actAt('punch',slideSide)) slideSide=slideSide==='left'?'right':'left';
});
for (const button of moveButtons) {
  button.addEventListener('click',()=>actAt(button.dataset.action,button.dataset.side));
}
for (const button of laneButtons) {
  button.addEventListener('click',()=>battle.setLane(Number(button.dataset.lane)));
}
for (const button of dodgeButtons) {
  button.addEventListener('click',()=>requestDodge(Number(button.dataset.dodge)));
}
for (const button of document.querySelectorAll('[data-held]')) {
  button.addEventListener('pointerdown',event => {
    if (!battle.active) return;
    button.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId,button.dataset.held);
    setDefense();
    event.preventDefault();
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) {
    button.addEventListener(type,event => {
      pointers.delete(event.pointerId);
      setDefense();
    });
  }
  button.addEventListener('keydown',event => {
    if (!['Space','Enter'].includes(event.code) || !battle.active) return;
    pointers.set('key:'+button.dataset.held,button.dataset.held);
    setDefense();
    event.preventDefault();
  });
  button.addEventListener('keyup',event => {
    if (!['Space','Enter'].includes(event.code)) return;
    pointers.delete('key:'+button.dataset.held);
    setDefense();
    event.preventDefault();
  });
}

window.addEventListener('keydown',event => {
  if (battle.progression.draft && !event.altKey && !event.ctrlKey && !event.metaKey &&
      ['Digit1','Digit2','Digit3'].includes(event.code)) {
    event.preventDefault();
    if (!event.repeat) battle.progression.choose(Number(event.code.at(-1))-1);
    return;
  }
  if (event.altKey || event.ctrlKey || event.metaKey || $('settings').open || $('guide').open || $('upgrade-dialog').open ||
    ['INPUT','SELECT','TEXTAREA'].includes(event.target.tagName)) return;
  if ((event.code==='Escape'||event.code==='KeyP') && !event.repeat && battle.status==='playing') {
    event.preventDefault();
    pauseBattle();
    return;
  }
  if (!battle.active) return;
  if (Object.hasOwn(laneKeys,event.code)) {
    event.preventDefault();
    if (mode==='keyboard' && !event.repeat) battle.setLane(laneKeys[event.code]);
  } else if (Object.hasOwn(dodgeKeys,event.code)) {
    event.preventDefault();
    if (!event.repeat) requestDodge(dodgeKeys[event.code]);
  } else if (event.code==='KeyL') {
    event.preventDefault();
    keys.add(event.code);
    setDefense();
  } else if (keyMoves[event.code]) {
    event.preventDefault();
    if (!event.repeat) {
      const [kind,side]=keyMoves[event.code];
      const slot=['pulse','lance','burst','chain'].indexOf(kind);
      actAt(slot>=0 && battle.hero==='sweetheart'?PALM_MOVES[slot]:slot>=0 && battle.hero==='saint'?SWORD_MOVES[slot]:kind,side);
    }
  } else if (event.code==='KeyF' && !event.repeat) {
    if (actAt('punch',slideSide)) slideSide=slideSide==='left'?'right':'left';
  }
});
window.addEventListener('keyup',event => {if (keys.delete(event.code)) setDefense();});
window.addEventListener('blur',()=>{
  releaseInputs();
  if(picking){pickHold.reset();pickState=null;}
});
document.addEventListener('visibilitychange',() => {
  firstFrame = undefined;
  if(picking && document.hidden){pickHold.reset();pickState=null;}
  if (document.hidden && battle.active) {
    manualPause = true;
    syncPause();
  }
});
window.addEventListener('pagehide',() => {stopMedia();pose.dispose();});

function frame(now) {
  const elapsed = firstFrame===undefined ? 0 : (now-firstFrame)/1000;
  const dt = Math.min(.08,elapsed);
  firstFrame = now;
  if (tracking && now-trackingAt>(battle.hero==='sweetheart' && recognizer.mode==='forgiving'?950:480)) {
    if(mode!=='keyboard')battle.followCamera(null);
    tracking = null;
    recognizer.reset();
    setDefense();
  }
  battle.update(battle.progression.draft?elapsed:dt);
  advanceTraining(dt);
  sendVideoFrame(now);
  scene?.render(dt,tracking,mode!=='keyboard');
  updateHUD();
  requestAnimationFrame(frame);
}

drawMotionIcons();
initLanguageUI(document,updateHUD);
let initialHero='warden';
try { initialHero=localStorage.getItem('rift-hero')??initialHero; } catch {}
selectHero(initialHero);
for (const input of document.querySelectorAll('input[name="hero"]')) input.addEventListener('change',()=>{
  if (!entering && !started && input.checked) {
    pickHold.reset();pickState=null;
    selectHero(input.value);
  }
});
loadPending = load().finally(()=>{loadPending=null;});
requestAnimationFrame(frame);
