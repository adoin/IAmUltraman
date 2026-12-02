import {test} from 'node:test';
import assert from 'node:assert/strict';
import {heroGesture,HeroPickHold} from '../src/hero-pick.js';

function swordFingers(){
  const points=Array.from({length:21},()=>({x:.5,y:.7,z:0}));
  for(const [base,x,bent] of [[5,.46,false],[9,.49,false],[13,.52,true],[17,.55,true]]){
    const y=bent?[.60,.57,.61,.64]:[.60,.55,.51,.47];
    for(let i=0;i<4;i++)points[base+i]={x,y:y[i],z:0};
  }
  return points;
}
test('hero choices distinguish fist, actual sword fingers, open palm and conflicting hands',()=>{
  const choice=(...hands)=>heroGesture(hands,640,480);
  const fist={category:'Closed_Fist'},palm={category:'Open_Palm'},sword={points:swordFingers(),category:'None'};
  assert.equal(choice(fist,fist),'warden');assert.equal(choice(sword),'saint');assert.equal(choice(palm),'sweetheart');
  assert.equal(choice({category:'Victory'}),null);
  assert.equal(choice(fist,sword),null);assert.equal(choice(),null);
  const folded=swordFingers(),opened=swordFingers();
  for(const i of [5,9])for(let j=0;j<4;j++)folded[i+j].y=[.60,.57,.61,.64][j];
  for(const i of [13,17])for(let j=0;j<4;j++)opened[i+j].y=[.60,.55,.51,.47][j];
  opened[4]={x:.39,y:.61,z:0};
  assert.equal(choice({points:folded}),'warden');
  assert.equal(choice({points:opened}),'sweetheart');
});
test('only sustained available gestures confirm; brief losses pause and switching starts a fresh hold',()=>{
  const hold=new HeroPickHold();
  hold.update('warden',0);
  assert.equal(hold.update('warden',200).preview,'warden');
  hold.update(null,260);
  assert.equal(hold.update('warden',340).progress,200/1150);
  assert.equal(hold.update('saint',400).progress,0);
  for(let t=650;t<=1400;t+=250)assert.equal(hold.update('saint',t).confirm,null);
  assert.equal(hold.update('saint',1550).confirm,'saint');
  for(let t=1600;t<2750;t+=200)assert.equal(hold.update('sweetheart',t).confirm,null);
  assert.equal(hold.update('sweetheart',2800).confirm,'sweetheart');
  hold.update(null,3500);
  assert.equal(hold.update('warden',4000).progress,0);
});
