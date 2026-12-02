import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GestureRecognizer} from '../src/gestures.js';

const point = (x,y,z=0) => ({x,y,z,visibility:.9,presence:.9});
function neutral() {
  const body = Array.from({length:33},()=>point(0,0));
  const parts = {
    0:[.50,.18],11:[.38,.28],12:[.62,.28],13:[.31,.43],14:[.69,.43],15:[.29,.59],16:[.71,.59],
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
    assert.equal(punched.horizontal,0);
    assert.ok(punched.pose.bones[left?'ForeL':'ForeR']);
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
    assert.equal(out.horizontal,0);
    assert.ok(out.pose.bones[left?'ShinL':'ShinR']);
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

test('a chest seal survives elbow occlusion and a child can throw both hands together diagonally',()=>{
  const detector=new GestureRecognizer(),body=neutral();
  body[15]=point(.47,.36,-.04);body[16]=point(.53,.36,-.04);
  detector.update(body,100);
  body[13].visibility=.02;
  assert.equal(detector.update(body,235).armed,true);
  body[16].visibility=.02;
  body[15]=point(.58,.47,-.04);
  assert.equal(detector.update(body,320).action,'pulse');
  detector.reset();body[13].visibility=.9;
  body[15]=point(.47,.36,-.04);body[16]=point(.53,.36,-.04);detector.update(body,100);
  body[15]=point(.58,.47,-.04);body[16]=point(.64,.47,-.04);
  assert.equal(detector.update(body,195).action,'pulse');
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

test('mirrored camera position is continuous, absolute, independent of distance, and survives loss of landmarks',()=>{
  const r=new GestureRecognizer();
  const at=(center,scale)=>neutral().map(p=>point(center+(p.x-.5)*scale,.5+(p.y-.5)*scale,p.z*scale));
  for(const [i,x] of [.50,.51,.67,.74,.90].entries()){
    const expected=Math.max(-1,(.5-x)/.38);
    assert.ok(Math.abs(r.update(at(x,1),i*70).horizontal-expected)<1e-6);
  }
  assert.equal(r.update(null,440).horizontal,null);
  for(const size of [.56,1.45])assert.ok(Math.abs(r.update(at(.68,size),560).horizontal+.18/.38)<1e-6);
  const partial=at(.95,1);partial[11].visibility=partial[23].visibility=0;
  assert.equal(r.update(partial,700).horizontal,-1);
});

test('head movement triggers only a single dodge without changing lane',()=>{
  const recognizer=new GestureRecognizer();
  const body=neutral().map(({x,y,z})=>point(x-.17,y,z));
  recognizer.update(body,100);
  assert.equal(recognizer.update(body,260).horizontal.toFixed(3),(.17/.38).toFixed(3));
  body[0].x-=.075;
  const dodge=recognizer.update(body,320);
  assert.equal(dodge.dodge,1);
  assert.equal(dodge.horizontal.toFixed(3),(.17/.38).toFixed(3));
  assert.equal(recognizer.update(body,450).dodge,0);
  body[0].x+=.075;
  recognizer.update(body,520);
  body[0].x+=.075;
  assert.equal(recognizer.update(body,580).dodge,-1);
  assert.equal(recognizer.update(body,740).horizontal.toFixed(3),(.17/.38).toFixed(3));
});

test('shifting shoulders under a still head does not trigger a dodge',()=>{
  const recognizer=new GestureRecognizer();
  const body=neutral();
  recognizer.update(body,100);
  for(const index of [11,12,13,14,15,16]) body[index].x+=.08;
  assert.equal(recognizer.update(body,170).dodge,0);
});

test('Sweetheart waits for a short lower-leg flick on either side, even after a high knee',()=>{
  for(const [knee,ankle,side] of [[25,27,'left'],[26,28,'right']]){
    const input=neutral(),g=new GestureRecognizer(),x=input[knee].x;
    const sample=t=>g.update(input,t,640,480,[],false,null,'sweetheart');
    input[knee]=point(x,.66,-.085);input[ankle]=point(x,.78,-.037);
    sample(0);
    input[knee]=point(x,.60,-.12);input[ankle]=point(x,.72,-.072);
    assert.equal(sample(100).action,null);
    input[ankle]=point(x,.71,-.111);
    const out=sample(180);
    assert.equal(out.action,'kick');assert.equal(out.side,side);
    assert.equal(sample(240).action,null);
    input[ankle]=point(x,.735,-.071);
    assert.equal(sample(340).action,null);
    input[ankle]=point(x,.71,-.112);
    assert.equal(sample(430).action,'kick');
  }
});
