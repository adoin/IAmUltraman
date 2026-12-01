import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GestureRecognizer} from '../src/gestures.js';

const point = (x,y,z=0) => ({x,y,z,visibility:.9,presence:.9});
function neutral() {
  const body = Array.from({length:33},()=>point(0,0));
  const parts = {
    11:[.38,.28],12:[.62,.28],13:[.31,.43],14:[.69,.43],15:[.29,.59],16:[.71,.59],
    23:[.42,.56],24:[.58,.56],25:[.42,.74],26:[.58,.74],27:[.42,.94],28:[.58,.94],
  };
  for (const [index,xyz] of Object.entries(parts)) body[index]=point(...xyz);
  return body;
}

test('small mirrored punch and kick motions return their correct side without a sustained repeat',() => {
  for (const side of ['left','right']) {
    const left = side==='left', wrist = left?15:16, ankle = left?27:28, knee=left?25:26;
    const punch = new GestureRecognizer();
    const bent = neutral();
    bent[wrist] = point(left?.37:.63,.37,-.01);
    punch.update(bent,100);
    bent[wrist] = point(left?.30:.70,.46,-.065);
    const punched = punch.update(bent,160);
    assert.equal(punched.action,'punch');
    assert.equal(punched.side,side);
    assert.ok(punched.limbs[side].hand.depth>.2);
    assert.equal(punched.moveX,0);
    assert.ok(left ? punched.aim.x>.5 : punched.aim.x<.5);
    assert.equal(punch.update(bent,220).action,null);

    const kick = new GestureRecognizer();
    const raised = neutral();
    raised[knee]=point(left?.44:.56,.65,-.067);
    raised[ankle]=point(left?.43:.57,.78,-.024);
    kick.update(raised,100);
    raised[ankle]=point(left?.43:.57,.70,-.086);
    const out=kick.update(raised,160);
    assert.equal(out.action,'kick');
    assert.equal(out.side,side);
    assert.ok(out.limbs[side].foot.depth>.3);
    assert.equal(out.moveDepth,0);
    assert.ok(out.aim.y>punched.aim.y);
    assert.equal(kick.update(raised,220).action,null);
  }
});

test('the four seal shapes need dwell, then release with a gentle flick',() => {
  for (const [kind,leftY,rightY] of [['pulse',.36,.36],['lance',.2,.2],['burst',.57,.57],['chain',.29,.50]]) {
    const gestures = new GestureRecognizer();
    const body = neutral();
    body[15]=point(.47,leftY,-.04);
    body[16]=point(.52,rightY,-.04);
    const begin=gestures.update(body,100);
    assert.equal(begin.seal,kind);
    assert.equal(begin.armed,false);
    const partial=gestures.update(body,195);
    assert.ok(partial.charge>0 && partial.charge<1);
    const armed=gestures.update(body,295);
    assert.equal(armed.armed,true);
    assert.equal(armed.action,null);
    body[16]=point(.59,rightY,-.103);
    const cast=gestures.update(body,355);
    assert.equal(cast.action,kind);
    assert.equal(cast.side,'right');
    assert.equal(gestures.update(body,410).action,null);
  }
});

test('a held ready pose stays available when the player takes time to copy it',()=>{
  const detector=new GestureRecognizer();
  const body=neutral();
  body[15]=point(.37,.37,-.01);
  for(let time=100;time<=1800;time+=100) assert.equal(detector.update(body,time).action,null);
  body[15]=point(.30,.46,-.10);
  assert.equal(detector.update(body,1860).action,'punch');
});

test('partial frames restrict only the unavailable limbs and losing the subject cancels primed seals',() => {
  const gestures = new GestureRecognizer();
  const body=neutral();
  body[27].visibility=body[28].visibility=.1;
  body[15]=point(.47,.36,-.04);
  body[16]=point(.52,.36,-.04);
  assert.equal(gestures.update(body,100).legs,false);
  assert.equal(gestures.update(body,305).armed,true);
  gestures.update(null,345);
  body[16]=point(.59,.36,-.103);
  assert.equal(gestures.update(body,400).action,null);
});

test('small calibrated torso translations drive both movement axes and recenter clears them',() => {
  const recognizer = new GestureRecognizer();
  const initial = recognizer.update(neutral(),100);
  assert.equal(initial.moveX,0);
  assert.equal(initial.moveDepth,0);
  const closer = neutral().map(({x,y,...rest})=>point(.62+(x-.5)*1.25,.45+(y-.45)*1.25,rest.z));
  const shifted = recognizer.update(closer,175);
  assert.equal(shifted.moveX,0);
  assert.equal(shifted.moveDepth,0);
  const walking = recognizer.update(closer,405);
  assert.ok(walking.moveX<-.2 && walking.moveDepth>.4);
  assert.ok(Math.abs(walking.lean)<.01);
  recognizer.reset();
  const recentered = recognizer.update(closer,475);
  assert.equal(recentered.moveX,0);
  assert.equal(recentered.moveDepth,0);
});

test('leaning over planted hips and holding a seal never start a walk',()=>{
  const recognizer = new GestureRecognizer();
  recognizer.update(neutral(),100);
  const upper = neutral();
  for(const index of [11,12,13,14,15,16]) upper[index].x+=.12;
  recognizer.update(upper,175);
  const stance = recognizer.update(upper,420);
  assert.equal(stance.moveX,0);
  assert.equal(stance.moveDepth,0);
  assert.ok(Math.abs(stance.lean)>.15);
  const sealed = neutral().map(({x,y,z})=>point(x+.13,y,z));
  sealed[15]=point(.60,.36,-.04);
  sealed[16]=point(.65,.36,-.04);
  recognizer.update(sealed,500);
  const held = recognizer.update(sealed,755);
  assert.equal(held.armed,true);
  assert.equal(held.moveX,0);
});
