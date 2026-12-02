const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const visible=p=>p && Number.isFinite(p.x) && Number.isFinite(p.y) &&
  (p.visibility??1)>=.30 && (p.presence??1)>=.30;
const middle=(a,b)=>a&&b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2}:null;
function direction(a,b) {
  if (!a||!b) return null;
  const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z,n=Math.hypot(x,y,z);
  return n>1e-5?{x:x/n,y:y/n,z:z/n}:null;
}

export function cameraHorizontal(points) {
  const mid=(a,b)=>visible(points?.[a])&&visible(points[b])?(points[a].x+points[b].x)/2:null;
  const hips=mid(23,24), shoulders=mid(11,12);
  const x=hips!==null&&shoulders!==null?.65*hips+.35*shoulders:hips??shoulders;
  if (x!==null) return clamp((.5-x)/.38,-1,1);
  // At the edge the far shoulder and hip can disappear before the centre reaches the margin.
  const remaining=[11,12,23,24].map(i=>points?.[i]).filter(visible);
  if(remaining.length>=2 && remaining.every(p=>p.x>.82))return -1;
  if(remaining.length>=2 && remaining.every(p=>p.x<.18))return 1;
  return null;
}

export function bodyPose(points,world,width,height) {
  if(!points)return null;
  const p=points.map((point,i)=>{
    if(!visible(point))return null;
    const metric=world?.[i];
    if(world?.length===points.length)return visible(metric)&&Number.isFinite(metric.z)?{x:-metric.x,y:-metric.y,z:metric.z}:null;
    return {x:-point.x*width,y:-point.y*height,z:(point.z??0)*width};
  });
  const hips=middle(p[23],p[24]),shoulders=middle(p[11],p[12]),ears=middle(p[7],p[8]);
  const earLine=direction(p[7],p[8]);
  const bones={Torso:direction(hips,shoulders),Head:direction(shoulders,earLine?ears:p[0])};
  for(const [i,side] of ['L','R'].entries()){
    bones['Upper'+side]=direction(p[11+i],p[13+i]);
    bones['Fore'+side]=direction(p[13+i],p[15+i]);
    bones['Thigh'+side]=direction(p[23+i],p[25+i]);
    bones['Shin'+side]=direction(p[25+i],p[27+i]);
  }
  const support=[];
  for(const side of ['L','R'])if(bones['Thigh'+side]&&bones['Shin'+side]){
    support.push(-(bones['Thigh'+side].y+bones['Shin'+side].y)/2);
  }
  return {bones,shoulderLine:direction(p[11],p[12]),earLine,
    crouch:support.length===2?clamp(1-Math.max(...support),0,1):0};
}
