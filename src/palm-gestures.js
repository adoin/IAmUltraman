import {matchHands} from './sword-gestures.js';

// Wrist trajectories are in shoulder widths. Match finger shapes in camera space before mirroring a swipe.
export class PalmGestures {
  constructor(){this.reset();}
  reset(){this.lastOpen=[-Infinity,-Infinity];this.frames=[];this.quietUntil=0;this.high=null;}
  update(wrists,screen,hands,time,easy=true){
    const assigned=matchHands(screen,hands);
    const open=wrists.map((w,i)=>{
      if(assigned[i])this.lastOpen[i]=assigned[i].palm?time:-Infinity;
      return !!w && time-this.lastOpen[i]<(easy?250:150);
    });
    const [l,r]=wrists;
    const out={open,index:0,action:null,direction:0};
    this.frames=this.frames.filter(f=>time-f.time<(easy?950:650));
    const pair=open.every(Boolean);
    if(pair && Math.max(l.y,r.y)<-.12 && (!this.high || time-this.high.time>1200 ||
       l.y+r.y<=this.high.y[0]+this.high.y[1]))this.high={time,y:[l.y,r.y]};
    if(!open.some(Boolean))this.high=null;
    if(time>=this.quietUntil){
      const threshold=easy?.34:.52;
      if(pair && this.high && time-this.high.time<1200 &&
         l.y-this.high.y[0]>threshold && r.y-this.high.y[1]>threshold)out.action='starfall';
      const history=this.frames.filter(f=>time-f.time>=55);
      if(!out.action && pair && Math.abs(l.x-r.x)<.92 && Math.abs((l.x+r.x)/2)<.8 &&
         Math.max(l.y,r.y)<1.15 && history.some(f=>f.open.every(Boolean) &&
           Math.abs(f.wrists[0].x-f.wrists[1].x)-Math.abs(l.x-r.x)>threshold))out.action='gather';
      for(const f of history){
        if(out.action)break;
        if(pair && !f.open.every(Boolean))continue;
        for(let i=0;i<2;i++){
          if(!open[i]||!f.open[i])continue;
          const dx=wrists[i].x-f.wrists[i].x,dy=wrists[i].y-f.wrists[i].y;
          if(pair && f.open[1-i]){
            // A resting second palm may remain open. Only suppress single-hand casts during a two-hand motion.
            const other=wrists[1-i],prior=f.wrists[1-i];
            if(Math.hypot(other.x-prior.x,other.y-prior.y)>Math.hypot(dx,dy)*.48)continue;
          }
          if(-dy>threshold && -dy>Math.abs(dx)*1.15)out.action='lift';
          else if(Math.abs(dx)>threshold+.08 && Math.abs(dx)>Math.abs(dy)*1.2){
            out.action='push';out.direction=-Math.sign(dx);
          }
          if(out.action){out.index=i;break;}
        }
      }
    }
    if(out.action){this.frames=[];this.high=null;this.quietUntil=time+360;}
    else if(time>=this.quietUntil)this.frames.push({time,open,wrists:wrists.map(w=>w&&{...w})});
    return out;
  }
}
