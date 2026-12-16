const outlines={
    fist:'M11 31 L8 25 Q6 22 7 18 L8 13 Q9 10 12 12 Q13 7 17 9 Q19 6 22 9 Q25 7 27 11 L29 17 Q34 16 34 20 Q34 24 30 27 L27 31 L26 35 L13 35 Z M12 12 L12 18 M17 10 L17 17 M22 10 L22 17 M28 17 Q24 16 21 20 Q20 22 23 23 L27 22',
    sword:'M12 34 L10 28 Q7 26 7 21 L7 18 Q8 15 11 17 L13 20 L13 7 Q13 3 16 3 Q18 3 18 7 L18 17 L19 5 Q19 2 22 2 Q24 2 24 6 L23 19 Q25 15 28 18 L30 21 Q34 19 34 23 Q34 27 29 30 L27 35 Z M13 22 Q16 19 19 22 L22 25 Q24 27 26 24 M24 21 L27 24',
    scissors:'M12 35 10 29Q5 25 6 19Q8 16 12 19L15 21 9 7Q8 3 11 3Q13 2 15 6L20 16 25 5Q27 2 29 4Q31 5 29 9L25 19Q31 15 32 21L32 26 27 35Z M13 21Q18 17 22 23L24 26M24 20L27 24',
    palm:'M13 34 L11 29 L4 21 Q2 18 4 17 Q6 15 9 18 L12 21 L9 10 Q8 7 11 6 Q13 5 14 9 L17 17 L15 5 Q15 2 17 2 Q20 1 20 5 L21 16 L22 4 Q22 1 25 2 Q27 2 27 5 L26 17 L29 8 Q30 5 32 6 Q35 7 33 10 L32 22 Q32 28 27 32 L26 35 Z',
  };

const mint='#9bf2cb', warm='#ffd18b', ink='#e1efe9';
function hand(ctx,shape,x,y,scale,turn=0){
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(turn);
  ctx.scale(scale,scale);
  ctx.translate(-20,-20);
  ctx.lineWidth=scale<.8?2.7:1.9;
  ctx.strokeStyle=ink;
  ctx.fillStyle='#6acba139';
  const path=new Path2D(outlines[shape]);
  ctx.fill(path);ctx.stroke(path);ctx.restore();
}

function paint(ctx,kind){
  function line(path,color=mint,width=2.45){
    ctx.strokeStyle=color;
    ctx.lineWidth=width;
    ctx.stroke(new Path2D(path));
  }
  function dot(x,y,r=3,color=mint){
    ctx.fillStyle=color;
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  }
  function arrow(path){line(path,warm,2.15);}
  if(kind==='dodge'){
    dot(15,10,4.5,ink);
    line('M12 28L14 20L20 17L29 19L33 28',ink,2.8);
    arrow('M29 11Q25 4 19 4 M4 17L4 8L9 8 M4 8L10 15');
  }else if(kind==='punch'){
    hand(ctx,'fist',17,16,.86,-Math.PI/2);
    line('M31 10H39 M33 16H42 M31 22H37',warm,2);
  }else if(kind==='kick'){
    dot(29,5,3.3,ink);
    line('M28 11L25 18L33 27 M19 11L24 13L29 11L36 16',ink,3);
    line('M25 18L16 14L7 16L5 13',mint,3.4);
    arrow('M15 25Q8 25 5 21 M5 26V21H10');
  }else if(kind==='guard'){
    dot(22,9,4.6,ink);
    line('M14 28V19Q22 15 30 19V28',ink);
    line('M15 18L9 22L7 10 M29 18L35 22L37 10',mint,3);
    dot(7,8,3.4);dot(37,8,3.4);
  }else if(['pulse','lance','burst','chain'].includes(kind)){
    dot(16,6,4,ink);
    line('M5 23L7 15L13 12H19L25 15L27 23 M10 16L10 28 M22 16L22 28','#99b2ac',2);
    const y={pulse:17,lance:9,burst:25,chain:17}[kind];
    const stacked=kind==='chain';
    dot(stacked?16:12.5,stacked?13:y,3.05);
    dot(stacked?16:19.5,stacked?21:y,3.05);
    arrow('M30 17H41 M36 12L41 17L36 22');
  }else if(kind==='counter'){
    hand(ctx,'sword',13,14,.72);
    hand(ctx,'sword',31,18,.72,Math.PI);
  }else if(kind==='gather'){
    hand(ctx,'palm',22,16,.72);
    arrow('M1 16H9 M5 12L9 16L5 20 M43 16H35 M39 12L35 16L39 20');
  }else if(kind==='starfall'){
    hand(ctx,'palm',11,12,.61);
    hand(ctx,'palm',33,12,.61);
    arrow('M22 15V29 M17 24L22 29L27 24');
  }else if(kind==='push'||kind==='sweep'){
    hand(ctx,kind==='push'?'palm':'sword',14,16,.78);
    arrow('M26 15H42 M37 10L42 15L37 20');
    if(kind==='push')arrow('M30 10L25 15L30 20');
  }else{
    hand(ctx,kind==='lift'?'palm':'sword',15,16,.85);
    if(kind==='cleave')arrow('M30 5Q39 13 36 26 M31 21L36 26L41 21');
    if(kind==='rain')arrow('M35 25V4 M29 10L35 4L41 10 M30 27H40');
    if(kind==='lift')arrow('M32 26Q39 19 36 7 M31 12L36 7L41 12');
  }
}

function createIcon(kind,mirror=false){
  const canvas=document.createElement('canvas');
  canvas.width=132;canvas.height=96;
  canvas.className='motion-icon';
  canvas.setAttribute('aria-hidden','true');
  const ctx=canvas.getContext('2d');
  ctx.scale(3,3);
  ctx.lineCap=ctx.lineJoin='round';
  if(mirror){ctx.translate(44,0);ctx.scale(-1,1);}
  paint(ctx,kind);
  return canvas;
}

export function drawMotionIcons(){
  for(const canvas of document.querySelectorAll('canvas[data-hand]')){
    const ctx=canvas.getContext('2d');
    ctx.scale(canvas.width/40,canvas.height/40);
    ctx.lineCap=ctx.lineJoin='round';
    hand(ctx,canvas.dataset.hand,20,20,1);
  }
  const kinds=new Set();
  for(const button of document.querySelectorAll('.combat-controls button:not([data-lane])')){
    const {action,held,side,dodge}=button.dataset;
    const kind=action||held||'dodge';
    button.prepend(createIcon(kind,side==='right'||dodge==='1'));
    kinds.add(kind);
  }
  const equivalents={melee:'punch',defense:'guard',candyFist:'punch',candyHeel:'kick',swordBasics:'punch',swordSign:'rain'};
  for(const row of document.querySelectorAll('.guide-list > div')){
    const code=row.querySelector('dt').dataset.copy;
    const kind=equivalents[code]??code;
    if(kinds.has(kind))row.prepend(createIcon(kind));
  }
}
