const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y,(a.z??0)-(b.z??0));

// Test joint extension directly so two parallel fingers work without a canned "Victory" label.
export function swordHand(points,width,height) {
  if (points?.length!==21) return null;
  const p=points.map(v=>({x:v.x*width,y:v.y*height,z:(v.z??0)*width}));
  const finger=i=>dist(p[i],p[i+3])/Math.max(1,
    dist(p[i],p[i+1])+dist(p[i+1],p[i+2])+dist(p[i+2],p[i+3]));
  const extended=i=>finger(i)>.79 && dist(p[0],p[i+3])>dist(p[0],p[i+1])*1.11;
  const folded=i=>finger(i)<.81 || dist(p[0],p[i+3])<dist(p[0],p[i+1])*1.05;
  const span=Math.max(1,dist(p[5],p[17]));
  const thumbTucked=dist(p[4],p[9])<span*1.18 || dist(p[4],p[13])<span;
  const first=extended(5),second=extended(9),ringFolded=folded(13),littleFolded=folded(17);
  const sign=first&&second&&ringFolded&&littleFolded&&thumbTucked&&dist(p[8],p[12])<span*.95;
  const fist=span>4 && !first && !second && folded(5)&&folded(9)&&ringFolded&&littleFolded&&thumbTucked;
  const palm=span>4 && first && second && extended(13)&&extended(17)&&dist(p[4],p[5])>span*.36 && dist(p[4],p[17])>span;
  const dx=(p[8].x+p[12].x-p[5].x-p[9].x)/2;
  const dy=(p[8].y+p[12].y-p[5].y-p[9].y)/2;
  return {wrist:points[0],sign,fist,palm,vertical:dy/Math.max(1,Math.hypot(dx,dy))};
}

export function matchHands(screenWrists,hands){
    const pairs=[];
    for (let i=0;i<2;i++) if (screenWrists[i]) for (const hand of hands) {
      if (!hand) continue;
      const gap=Math.hypot(screenWrists[i].x-hand.wrist.x,screenWrists[i].y-hand.wrist.y);
      if (gap<.19) pairs.push({i,hand,gap});
    }
    const assigned=[null,null], used=new Set();
    for (const {i,hand} of pairs.sort((a,b)=>a.gap-b.gap)) if (!assigned[i]&&!used.has(hand)) {
      assigned[i]=hand; used.add(hand);
    }
    return assigned;
}

export class SwordGestures {
  reset() { this.tracks=[[],[]]; this.signs=[null,null]; this.skyAt=[null,null]; this.skyLocked=[false,false]; this.quietUntil=0; this.counterHeld=false; }
  constructor() { this.reset(); }
  update(wrists,screenWrists,hands,time,easy,allowRain=true) {
    // Match in image space. Handedness labels differ between mirrored and file inputs.
    const assigned=matchHands(screenWrists,hands);
    const ready=wrists.map((w,i)=>{
      if (assigned[i]) this.signs[i]=assigned[i].sign?{at:time,vertical:assigned[i].vertical}:null;
      if (!w || !this.signs[i] || time-this.signs[i].at>(easy?220:110)) {
        this.tracks[i]=[];this.skyAt[i]=null;this.skyLocked[i]=false;
        return false;
      }
      this.tracks[i]=this.tracks[i].filter(s=>time-s.at<620);
      this.tracks[i].push({...w,at:time});
      return true;
    });
    const [l,r]=wrists;
    const pair=ready.every(Boolean) && Math.abs(l.x-r.x)<.93 && [l,r].every(w=>Math.abs(w.x)<1 && w.y>-.58 && w.y<1.15);
    const split=pair && this.tracks[0].some(a=>this.tracks[1].some(b=>a.at===b.at &&
      Math.abs(a.y-b.y)<.40 && (l.y-a.y)*(r.y-b.y)<0 && Math.abs((l.y-a.y)-(r.y-b.y))>.43));
    const opposite=pair && this.signs[0].vertical*this.signs[1].vertical<-.22;
    const counter=split||opposite;
    let action=null,sideIndex=0;
    if (counter && !this.counterHeld) action='counter';
    this.counterHeld=counter;
    for (let i=0;i<2;i++) {
      if (!ready[i]) continue;
      const w=wrists[i], history=this.tracks[i];
      const raised=easy?-.32:-.48;
      const sky=w.y<raised && this.signs[i].vertical<-.62;
      if (!sky && this.skyLocked[i]) {
        this.tracks[i]=[];this.skyAt[i]=null;
        if(w.y>-.2) this.skyLocked[i]=false;
        continue;
      }
      if (!sky) this.skyAt[i]=null;
      else this.skyAt[i]??=time;
      if (action || counter || time<this.quietUntil) continue;
      if (allowRain && sky && !this.skyLocked[i] && time-this.skyAt[i]>=(easy?430:540)) {
        action='rain';this.skyLocked[i]=true;
      } else if (history.some(p=>p.y<raised && w.y-p.y>(easy?.50:.68) && w.y-p.y>Math.abs(w.x-p.x)*.9)) action='cleave';
      else if (history.some(p=>Math.abs(p.x)<.96 && p.y>-.24 && p.y<1.1 &&
        Math.abs(w.x-p.x)>(easy?.47:.65) && Math.abs(w.x-p.x)>Math.abs(w.y-p.y)*1.35)) action='sweep';
      if (action) sideIndex=i;
    }
    if (action) { this.quietUntil=time+290; this.tracks=[[],[]]; }
    return {action,sideIndex,ready:ready.some(Boolean),signed:ready};
  }
}
