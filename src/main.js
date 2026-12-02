import {BattleEngine,MOVES,SWORD_MOVES,WAVES} from './combat.js';
import {BattleScene} from './scene.js';
import {GestureRecognizer} from './gestures.js';
import {PoseService} from './pose-service.js';
import {GameAudio} from './game-audio.js';
import {initLanguageUI,t} from './i18n.js';
import {CENTER_AIM,limitAim} from './targeting.js';
import {DRAFT_TIME,MANA_COST} from './progression.js';
import {UpgradeGestureHold} from './upgrade-gestures.js';
import {TRAINING_STEPS,SWORD_TRAINING,drawTrainingPose} from './training.js';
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
const aimKeys = ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'];
export let scene;
let mode = 'keyboard';
let loaded = false;
let entering = false;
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
let aim = CENTER_AIM;
let assistedAim = false;
let controlAim = null;
let heldChoice = {index:-1,progress:0};
let pickupNotice = null;
let training = null;
let trainingSteps=TRAINING_STEPS;
let poseLane = null;
const TRAINING_PREFIX = 'rift-training-v1-';

function aimTolerance() { return assistedAim ? (recognizer.mode==='forgiving'?.13:.08) : .012; }

function targeting(kind,controls) {
  return {kind,controls,forgiving:battle.hero==='warden' && recognizer.mode==='forgiving'};
}

function actAt(kind,side,prepared=false,controls=false) {
  if (!battle.active || !scene) return false;
  controlAim=controls?kind:null;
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
    return battle.act(kind,side,prepared,{target:battle.target,point:CENTER_AIM});
  }
  const sight=scene.aimAt(aim,aimTolerance(),targeting(kind,controls));
  return battle.act(kind,side,prepared,sight);
}

export const battle = new BattleEngine(event => {
  scene?.event(event);
  const {type,action,outcome,damage,critical,key,item,source} = event;
  if (type==='wave') scene?.syncEnemies();
  if (type==='dodge-start') audio.play('dodge');
  if (type==='action' && MOVES[action.kind].sword) audio.play(action.kind);
  if (type==='action' && (action.kind==='punch' || action.kind==='kick')) audio.play(action.kind);
  if (type==='launch') audio.play(action.kind+'Launch');
  if (type==='hit') {
    if (!MOVES[action.kind].sword) audio.impact(action,critical);
    else if (action.kind!=='rain'||action.fallen%5===1) audio.play('hit');
  }
  if (['kill','telegraph','cleared'].includes(type)) audio.play(type);
  if (type==='hit') {
    if (training) {
      passTrainingStep(action.kind);
      return;
    }
    if (critical) audio.play('critical');
    transient = critical ? {key:'critical',suffix:' −'+damage,until:battle.time+.7} :
      {raw:'−'+damage,until:battle.time+.45};
  } else if (type==='mana-short') {
    transient = {key:'manaShort',until:battle.time+.65};
  } else if (type==='upgrade-open') {
    releaseInputs();
    handHold.reset();
    heldChoice = {index:-1,progress:0};
  } else if (type==='upgrade') {
    audio.play('upgrade');
    transient = {key:source==='timeout'?'upgradeTimeout':'upgradeChosen',detail:key,until:battle.time+1.7};
  } else if (type==='pickup') {
    audio.play('pickup');
    const names = {experience:'pickupExperience',ward:'pickupWard',flow:'pickupFlow',mana:'pickupMana',repair:'pickupRepair'};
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
    if (!started || mode==='keyboard') return;
    stopMedia('cameraLost');
  },
  onResult(data) {
    if (data.epoch!==epoch || mode==='keyboard') return;
    if (data.draftId!==undefined) {
      if (battle.progression.draft?.id!==data.draftId || battle.paused) return;
      heldChoice = handHold.update(data.gesture,data.time);
      if (heldChoice.progress===1) battle.progression.choose(heldChoice.index,'gesture');
      return;
    }
    if (!battle.active) return;
    trackingAt = performance.now();
    const previous = tracking;
    const signs=battle.hero==='saint'?(data.handPoints??[]).map(p=>swordHand(p,data.width,data.height)):null;
    const allowRain=battle.intent>0 && battle.cooldown('rain')===0 && (!training || trainingSteps[training.index].id==='rain');
    tracking = recognizer.update(data.points,data.time,data.width,data.height,signs,allowRain);
    if (tracking.dodge && (!training || trainingSteps[training.index].id==='dodge')) requestDodge(tracking.dodge);
    if (!training && tracking.lane!==null && tracking.lane!==poseLane && battle.setLane(tracking.lane)) poseLane = tracking.lane;
    if (tracking.armed && !previous?.armed) audio.play('seal');
    setDefense();
    if (!tracking.action) return;
    if (!training) {
      aim = tracking.aim;
      assistedAim = true;
    }
    if (!actAt(tracking.action,tracking.side,true)) {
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
  setText($('result-title'),t(battle.status));
  setText($('result-stats'),`${t('wave')} ${battle.wave}　 ${t('level')} ${battle.progression.level}　 ${t('kills')} ${battle.stats.kills}`);
}
function showPreview() {
  $('preview').hidden = mode==='keyboard' || !started || !$('show-preview').checked;
}

function selectHero(hero) {
  battle.hero=hero==='saint'?'saint':'warden';
  const saint=battle.hero==='saint';
  trainingSteps=saint?SWORD_TRAINING:TRAINING_STEPS;
  document.querySelector('input[name="hero"][value="'+battle.hero+'"]').checked=true;
  document.querySelector('.melee-controls').hidden=saint;
  document.querySelector('.ranged-controls').hidden=saint;
  document.querySelector('.sword-controls').hidden=!saint;
  document.querySelector('.sword-guide').hidden=!saint;
  for (const row of document.querySelectorAll('.guide-list:first-of-type > div')) {
    const key=row.querySelector('dt').dataset.copy;
    row.hidden=saint && !['move','aim','loot'].includes(key);
  }
  const lead=document.querySelector('.lead');
  lead.dataset.copy=saint?'saintLead':'lead';
  setText(lead,t(lead.dataset.copy));
  const cameraHelp=document.querySelector('#guide .status');
  cameraHelp.dataset.copy=saint?'swordCameraHelp':'cameraHelp';
  setText(cameraHelp,t(cameraHelp.dataset.copy));
  $('intent').hidden=!saint;
  $('guard').hidden=saint;
  $('guard-value').parentElement.hidden=saint;
  scene?.selectHero();
}

function updateHUD() {
  updateUpgrade();
  updateTraining();
  $('training-replay').hidden = !loaded || battle.status==='playing';
  setText($('load-status'),t(status));
  if (!$('results').hidden) updateResult();
  setText($('pause'),t(manualPause?'resume':'pause'));
  if ($('hud').hidden) return;
  const target = scene?.selection;
  const enemyAttacker = battle.enemies.find(enemy => enemy.attack);
  const alive = battle.enemies.filter(enemy => enemy.hp>0).length;
  const progress = battle.progression;
  if (battle.hero==='saint') {
    setText($('intent-value'),battle.intent+' / 10');
    $('intent').style.setProperty('--fill',battle.intent*10+'%');
  }
  $('hp').value = battle.hp;
  $('guard').max = progress.maxShield;
  $('guard').value = battle.energy;
  $('mana').max = progress.maxMana;
  $('mana').value = progress.mana;
  $('xp').max = progress.goal;
  $('xp').value = progress.experience;
  setText($('hp-value'),Math.ceil(battle.hp)+(battle.hero==='saint'&&progress.barrier?' ◇'+progress.barrier:''));
  setText($('guard-value'),Math.ceil(battle.energy)+(progress.barrier?' ◇'+progress.barrier:''));
  setText($('mana-value'),String(Math.floor(progress.mana)));
  setText($('level-label'),t('level')+' '+progress.level);
  setText($('xp-value'),progress.experience+' / '+progress.goal);
  setText($('wave'),training ? t('training') : battle.wave>WAVES.length ? `${t('endless')} · ${t('wave')} ${battle.wave}` :
    `${t('wave')} ${battle.wave} / ${WAVES.length}`);
  setText($('enemy-name'),training ? t('trainingTarget') : target?t(target.kind):t(alive?'aimAtCreature':'clear'));
  $('enemy-hp').value = target ? target.hp/target.maxHp*100 : 0;
  setText($('remaining'),training?'':`${t('remaining')} ${alive}`);
  const reticle = $('reticle');
  const sight=scene?.selectionPoint??aim;
  reticle.style.left = sight.x*100+'%';
  reticle.style.top = sight.y*100+'%';
  reticle.classList.toggle('locked',!!target);
  $('threat').hidden = !enemyAttacker;
  if (enemyAttacker) {
    const warning = t(enemyAttacker.attack.kind);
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
    const message = battle.hero==='saint' ? t(pose.hands==='error'?'swordHandError':pose.hands!=='ready'?'swordHandWait':tracking?.swordReady?'swordReady':'swordWaiting') :
      tracking?.armed ? t(tracking.seal)+' · '+t('castReady') :
      tracking?.seal ? t(tracking.seal) :
      t(tracking?.tracking ? tracking.legs?'tracking':'fullBody':'findBody');
    setText($('pose-label'),message);
    $('seal-progress').hidden = !tracking?.seal;
    $('seal-progress').value = tracking?.charge??0;
  }

  for (const button of moveButtons) {
    const kind = button.dataset.action;
    const left = battle.cooldown(kind);
    const anotherStep = training && (trainingSteps[training.index].id!==kind || training.passedAt!==null);
    const cost = MANA_COST[kind]??0;
    button.setAttribute('aria-disabled',String(!battle.active||left>0||!!anotherStep||cost>progress.mana||kind==='rain'&&!battle.intent));
    button.classList.toggle('training-control',!!training&&!anotherStep);
    const display = button.querySelector('small');
    if (display) setText(display,left>0?left.toFixed(1)+'s':kind==='rain'?battle.intent+' × 10':cost?cost+' '+t('mana'):'');
  }
  for (const button of laneButtons) {
    button.setAttribute('aria-pressed',String(Number(button.dataset.lane)===battle.player.lane));
    button.setAttribute('aria-disabled',String(!!training||!battle.active||battle.dodging));
  }
  for (const button of dodgeButtons) {
    const practicing = training && trainingSteps[training.index].id==='dodge' && training.passedAt===null;
    button.classList.toggle('training-control',!!practicing);
    button.setAttribute('aria-disabled',String(!battle.active||battle.time<battle.dodgeReadyAt||!!training&&!practicing));
  }
}

function trainingGroup() { return (battle.hero==='saint'?'saint-':'')+(mode==='keyboard'?'keyboard':'motion'); }

function trainingCompleted(group) {
  try {return localStorage.getItem(TRAINING_PREFIX+group)==='done';} catch {return false;}
}

function prepareTrainingStep() {
  const step = trainingSteps[training.index];
  releaseInputs();
  battle.setTrainingDistance(step.distance);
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
    (step.id==='dodge'?tracking.head:step.id==='kick'?tracking.legs:hands>=(['punch','sweep','cleave','rain'].includes(step.id)?1:2));
  $('training-diagrams').hidden = !motion;
  const key = training.passedAt!==null?'trainPassed':
    motion&&!bodyVisible?(step.id==='dodge'?'trainSeeHead':step.id==='kick'?'trainSeeLegs':'trainSeeArms'):
      motion&&battle.hero==='saint' && step.id!=='dodge' && !tracking?.swordReady ?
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
    setText(button.querySelector('small'),t(key+'Help'));
    button.dataset.gesture = String(heldChoice.index===index);
  }
  setText($('upgrade-input'),t(mode==='keyboard'||pose.hands==='error'?'upgradeKeys':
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
  battle.setDefense(battle.hero!=='saint' && guard && (!training||trainingSteps[training.index].id==='guard'));
}

function requestDodge(direction) {
  if (training && (trainingSteps[training.index].id!=='dodge'||training.passedAt!==null)) return;
  if (battle.dodge(direction)) passTrainingStep('dodge');
}

function releaseInputs() {
  keys.clear();
  pointers.clear();
  tracking = null;
  poseLane = null;
  recognizer.reset();
  battle.guardHeld = false;
  battle.guardQueued = false;
  battle.dropGuard();
  battle.dodgeDirection = 0;
}

function syncPause() {
  battle.paused = manualPause || $('guide').open || $('settings').open;
  if (battle.paused) releaseInputs();
  updateHUD();
}

function stopMedia(message) {
  epoch++;
  stream?.getTracks().forEach(track => track.stop());
  stream = null;
  video.pause();
  video.loop = false;
  video.srcObject = null;
  video.removeAttribute('src');
  if (videoUrl) URL.revokeObjectURL(videoUrl);
  videoUrl = null;
  mode = 'keyboard';
  releaseInputs();
  showPreview();
  if (message && started && battle.status==='playing') {
    transient = {key:message,until:battle.time+2.5};
  }
}

function enterBattle({forceTraining=false,skipTraining=false}={}) {
  started = true;
  aim = CENTER_AIM;
  controlAim=null;
  assistedAim = false;
  manualPause = false;
  trackingAt = performance.now();
  videoTime = -1;
  transient = null;
  pickupNotice = null;
  hitUntil = 0;
  $('landing').hidden = true;
  $('results').hidden = true;
  $('hud').hidden = false;
  $('pause').hidden = false;
  const group = trainingGroup();
  training = !skipTraining && (forceTraining || !trainingCompleted(group)) ? {index:0,group} : null;
  battle.start({training:!!training});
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
      const width=battle.hero==='saint'?960:640;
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
    mode = source;
    pose.prepareHands();
    if ($('settings').open) $('settings').close();
    enterBattle({forceTraining});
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
    $('start-camera').disabled = !loaded;
    $('start-keyboard').disabled = !loaded;
  }
}

async function sendVideoFrame(now) {
  const draftId = battle.progression.draft?.id;
  const canTrack = battle.active || (draftId!==undefined && !battle.paused && pose.hands==='ready');
  if (mode==='keyboard' || !canTrack || !pose.ready || pose.busy ||
    now-lastFrame<55 || video.readyState<2 || video.currentTime===videoTime) return;
  const session = epoch;
  videoTime = video.currentTime;
  lastFrame = now;
  const scale = Math.min(1,(battle.hero==='saint'?960:640)/Math.max(video.videoWidth,video.videoHeight));
  try {
    const bitmap = await createImageBitmap(video,{
      resizeWidth:Math.max(1,Math.round(video.videoWidth*scale)),
      resizeHeight:Math.max(1,Math.round(video.videoHeight*scale)),
    });
    if (session===epoch && !battle.paused && battle.status==='playing' &&
        draftId===battle.progression.draft?.id) pose.sendFrame(bitmap,now,session,draftId,battle.hero==='saint');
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
    setStatus('ready');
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
$('start-camera').addEventListener('click',() => playWithMedia('camera'));
$('restart').addEventListener('click',()=>keyboardStart());
$('training-skip').addEventListener('click',finishTraining);
$('training-keyboard').addEventListener('click',()=>{
  $('guide').close();
  keyboardStart(true);
});
$('training-camera').addEventListener('click',()=>{
  $('guide').close();
  playWithMedia('camera',undefined,true);
});
$('home').addEventListener('click',() => {
  started = false;
  stopMedia();
  battle.reset();
  scene?.syncEnemies();
  $('results').hidden = true;
  $('landing').hidden = false;
  $('start-keyboard').focus();
});

for (const id of ['guide','settings']) {
  const dialog = $(id);
  $(id+'-open').addEventListener('click',() => {
    dialog.showModal();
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
  if (!manualPause) $('game').focus();
}
$('pause').addEventListener('click',pauseBattle);
$('upgrade-dialog').addEventListener('cancel',event=>event.preventDefault());
for (const button of upgradeButtons) {
  button.addEventListener('click',()=>battle.progression.choose(Number(button.dataset.upgrade)));
}
function pointerAim(event) {
  if (!battle.active || training) return;
  controlAim=null;
  const bounds = $('game').getBoundingClientRect();
  aim = {x:limitAim((event.clientX-bounds.left)/bounds.width),y:limitAim((event.clientY-bounds.top)/bounds.height)};
  assistedAim = false;
}
$('game').addEventListener('pointermove',pointerAim);
$('game').addEventListener('pointerdown',pointerAim);
$('game').addEventListener('click',event => {
  if (event.pointerType==='touch') return;
  if (actAt('punch',slideSide)) slideSide=slideSide==='left'?'right':'left';
});
for (const button of moveButtons) {
  const kind=button.dataset.action;
  for (const type of ['pointerenter','focus']) button.addEventListener(type,()=>{controlAim=kind;});
  for (const type of ['pointerleave','blur']) button.addEventListener(type,()=>{
    if(controlAim===kind) controlAim=null;
  });
  button.addEventListener('click',() => actAt(kind,button.dataset.side,false,true));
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
  if (event.altKey || event.ctrlKey || event.metaKey || $('settings').open || $('guide').open ||
    ['INPUT','SELECT','TEXTAREA'].includes(event.target.tagName)) return;
  if ((event.code==='Escape'||event.code==='KeyP') && !event.repeat && battle.status==='playing') {
    event.preventDefault();
    pauseBattle();
    return;
  }
  if (!battle.active) return;
  if (Object.hasOwn(laneKeys,event.code)) {
    event.preventDefault();
    if (!event.repeat) battle.setLane(laneKeys[event.code]);
  } else if (Object.hasOwn(dodgeKeys,event.code)) {
    event.preventDefault();
    if (!event.repeat) requestDodge(dodgeKeys[event.code]);
  } else if (event.code==='KeyL' || aimKeys.includes(event.code)) {
    event.preventDefault();
    keys.add(event.code);
    setDefense();
  } else if (keyMoves[event.code]) {
    event.preventDefault();
    if (!event.repeat) {
      const [kind,side]=keyMoves[event.code];
      const slot=['pulse','lance','burst','chain'].indexOf(kind);
      actAt(battle.hero==='saint' && slot>=0?SWORD_MOVES[slot]:kind,side);
    }
  } else if (event.code==='KeyF' && !event.repeat) {
    if (actAt('punch',slideSide)) slideSide=slideSide==='left'?'right':'left';
  }
});
window.addEventListener('keyup',event => {if (keys.delete(event.code)) setDefense();});
window.addEventListener('blur',releaseInputs);
document.addEventListener('visibilitychange',() => {
  firstFrame = undefined;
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
  if (tracking && now-trackingAt>480) {
    tracking = null;
    recognizer.reset();
    setDefense();
  }
  if (!training && battle.active && aimKeys.some(key=>keys.has(key))) {
    controlAim=null;
    const dx = Number(keys.has('ArrowRight'))-Number(keys.has('ArrowLeft'));
    const dy = Number(keys.has('ArrowDown'))-Number(keys.has('ArrowUp'));
    aim = {x:limitAim(aim.x+dx*dt*.76),y:limitAim(aim.y+dy*dt*.76)};
    assistedAim = false;
  }
  battle.update(battle.progression.draft?elapsed:dt);
  advanceTraining(dt);
  sendVideoFrame(now);
  scene?.render(dt,tracking,aim,aimTolerance(),mode!=='keyboard',targeting(controlAim,!!controlAim));
  updateHUD();
  requestAnimationFrame(frame);
}

initLanguageUI(document,updateHUD);
let initialHero='warden';
try { initialHero=localStorage.getItem('rift-hero')??initialHero; } catch {}
selectHero(initialHero);
for (const input of document.querySelectorAll('input[name="hero"]')) input.addEventListener('change',()=>{
  if (!entering && !started && input.checked) {
    selectHero(input.value);
    try { localStorage.setItem('rift-hero',input.value); } catch {}
  }
});
loadPending = load().finally(()=>{loadPending=null;});
requestAnimationFrame(frame);
