export const TRAINING_STEPS = [
  {id:'punch',title:'trainPunch',hint:'trainPunchHint',keys:'Z / X',distance:3.2},
  {id:'kick',title:'trainKick',hint:'trainKickHint',keys:'C / V',distance:3.7},
  {id:'guard',title:'defense',hint:'trainGuardHint',keys:'L',distance:4.5},
  {id:'dodge',title:'trainDodge',hint:'trainDodgeHint',keys:'Q / E',distance:4.5},
  {id:'pulse',title:'pulse',hint:'trainPulseHint',keys:'1',distance:7},
  {id:'lance',title:'lance',hint:'trainLanceHint',keys:'2',distance:7},
  {id:'burst',title:'burst',hint:'trainBurstHint',keys:'3',distance:7},
  {id:'chain',title:'chain',hint:'trainChainHint',keys:'4',distance:7},
];

const neutral = {
  shoulders:[[30,29],[66,29]],
  elbows:[[22,48],[74,48]],
  wrists:[[25,63],[71,63]],
  hips:[[37,58],[59,58]],
  knees:[[36,76],[60,76]],
  ankles:[[34,95],[62,95]],
};
export const SWORD_TRAINING=[
  {id:'fistBlade',title:'fistBlade',hint:'fistBladeHelp',keys:'Z / X',distance:6},
  {id:'heelBlade',title:'heelBlade',hint:'heelBladeHelp',keys:'C / V',distance:6},
  {id:'sweep',title:'sweep',hint:'sweepHelp',keys:'1',distance:6},
  {id:'cleave',title:'cleave',hint:'cleaveHelp',keys:'2',distance:6},
  {id:'counter',title:'counter',hint:'counterHelp',keys:'3',distance:5},
  {id:'rain',title:'rain',hint:'rainHelp',keys:'4',distance:8},
  TRAINING_STEPS.find(step=>step.id==='dodge'),
];
const palmPoses={
  lift:[[[28,60],[69,57]],[[27,60],[68,28]]],push:[[[27,60],[46,39]],[[27,60],[84,39]]],
  gather:[[[16,38],[80,38]],[[42,41],[54,41]]],starfall:[[[28,13],[68,13]],[[28,53],[68,53]]],
};
export const PALM_TRAINING=[
  ...['lift','push','gather','starfall'].map((id,i)=>({id,title:id,hint:id+'Help',keys:String(i+1),distance:6})),
  {...TRAINING_STEPS[0],id:'candyFist',title:'candyFist',hint:'stoneFistHelp'},
  {...TRAINING_STEPS[1],id:'candyHeel',title:'candyHeel',hint:'stoneKickHelp'},TRAINING_STEPS[3],
];
const swordPoses={
  sweep:[[44,41],[79,43]],cleave:[[69,14],[70,58]],
  counter:[[53,40],[54,52]],rain:[[65,40],[66,12]],
};
const handSeals = {
  pulse:{elbows:[[27,47],[69,47]],wrists:[[42,44],[54,44]]},
  lance:{elbows:[[31,41],[65,41]],wrists:[[42,15],[54,15]]},
  burst:{elbows:[[25,48],[71,48]],wrists:[[42,62],[54,62]]},
  chain:{elbows:[[25,46],[71,51]],wrists:[[47,36],[49,58]]},
};

export function drawTrainingPose(canvas,kind,release) {
  if(kind==='fistBlade'||kind==='candyFist')kind='punch';
  if(kind==='heelBlade'||kind==='candyHeel')kind='kick';
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const pose = {...neutral};
  const accent = '#aff8d6';
  const muted = '#869c94';
  let focus = [];
  let forward = null;
  let head = [48,15];
  if (kind==='punch') {
    pose.elbows=[[26,44],[68,48]];
    pose.wrists=release?[[18,32],[63,50]]:[[38,37],[63,50]];
    focus=['arm0'];
    if (release) forward=pose.wrists[0];
  } else if (kind==='kick') {
    pose.elbows=[[25,43],[71,43]];
    pose.wrists=[[34,39],[62,39]];
    pose.knees=release?[[28,63],[60,76]]:[[31,57],[60,76]];
    pose.ankles=release?[[17,65],[62,95]]:[[38,73],[62,95]];
    focus=['leg0'];
    if (release) forward=pose.ankles[0];
  } else if (kind==='dodge') {
    if (release) {
      head=[36,15];
      forward=head;
    }
  } else if (kind==='guard') {
    if (release) {
      pose.elbows=[[26,47],[70,47]];
      pose.wrists=[[35,24],[61,24]];
      focus=['arm0','arm1'];
    }
  } else if(palmPoses[kind]){
    pose.wrists=palmPoses[kind][Number(release)];
    pose.elbows=pose.wrists.map(([x,y],i)=>[(x+pose.shoulders[i][0])/2+(i?5:-5),(y+29)/2+9]);
    focus=['lift','push'].includes(kind)?['arm1']:['arm0','arm1'];
  } else if (swordPoses[kind]) {
    pose.elbows=[[25,48],[72,35]];
    pose.wrists=[[31,55],swordPoses[kind][Number(release)]];
    if (kind==='counter') pose.wrists[0]=release?[42,30]:[42,44];
    focus=kind==='counter'?['arm0','arm1']:['arm1'];
    forward=pose.wrists[1];
  } else {
    Object.assign(pose,handSeals[kind]);
    focus=['arm0','arm1'];
    if (release) {
      pose.elbows=[pose.elbows[0],[73,43]];
      pose.wrists=[pose.wrists[0],[82,37]];
      focus=['arm1'];
      forward=pose.wrists[1];
    }
  }
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.save();
  ctx.scale(canvas.width/96,canvas.height/106);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  function line(points,color,width) {
    ctx.strokeStyle=color;
    ctx.lineWidth=width;
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for(const point of points.slice(1))ctx.lineTo(...point);
    ctx.stroke();
  }
  function circle([x,y],radius,color) {
    ctx.fillStyle=color;
    ctx.beginPath();
    ctx.arc(x,y,radius,0,Math.PI*2);
    ctx.fill();
  }
  circle(head,7,kind==='dodge'&&release?accent:muted);
  line([pose.shoulders[0],pose.shoulders[1],pose.hips[1],pose.hips[0],pose.shoulders[0]],muted,3);
  line([[48,24],[48,57]],muted,3);
  for(let i=0;i<2;i++){
    const arm=focus.includes('arm'+i)?accent:muted;
    const leg=focus.includes('leg'+i)?accent:muted;
    line([pose.shoulders[i],pose.elbows[i],pose.wrists[i]],arm,4.3);
    line([pose.hips[i],pose.knees[i],pose.ankles[i]],leg,4.3);
    circle(pose.wrists[i],3.9,arm);
    if(palmPoses[kind] && focus.includes('arm'+i)){
      const [x,y]=pose.wrists[i];
      for(const dx of [-5,-2.5,0,2.5,5])line([[x+dx*.35,y],[x+dx,y-7+Math.abs(dx)*.5]],accent,1.3);
    }
    if (swordPoses[kind] && focus.includes('arm'+i)) {
      const [x,y]=pose.wrists[i],dy=kind==='counter'&&i===1?7:-7;
      for (const dx of [-1.5,1.5]) line([[x+dx,y],[x+dx+1,y+dy]],accent,1.5);
    }
    circle(pose.ankles[i],3.4,leg);
  }
  if(forward){
    ctx.beginPath();
    ctx.arc(...forward,8.6,0,Math.PI*2);
    ctx.strokeStyle=accent;
    ctx.lineWidth=1.3;
    ctx.stroke();
  }
  ctx.restore();
}
