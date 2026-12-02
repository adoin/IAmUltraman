export const CENTER_AIM = Object.freeze({x:.5,y:.5});
export const limitAim = value => Math.min(.985,Math.max(.015,value));

// A direct contact wins over assisted proximity. Overlapping contacts resolve
// toward the camera, while assistance prefers the smallest screen-side miss.
export function chooseScreenTarget(point,candidates,tolerance) {
  let closest = null;
  let best = Infinity;
  for (const candidate of candidates) {
    const {bounds,contact,depth} = candidate;
    const dx = Math.max(bounds.left-point.x,point.x-bounds.right,0);
    const dy = Math.max(bounds.top-point.y,point.y-bounds.bottom,0);
    const miss = Math.hypot(dx,dy);
    if (!contact && miss>tolerance) continue;
    const score = contact ? depth*.0001 : 1+miss+depth*.0001;
    if (score<best) {
      best = score;
      closest = candidate;
    }
  }
  return closest;
}

// Keep a deliberate screen hit first. When the player uses a separate attack
// control, the pointer's trip to the HUD should not discard the last valid target.
export function resolveAttackTarget(point,candidates,tolerance,{forgiving=false,controls=false,preferred=null,reach=Infinity,melee=false,closeReach=0}={}) {
  const aimed=chooseScreenTarget(point,candidates,tolerance);
  if (!forgiving) return {match:aimed,automatic:false};
  const inReach=c=> (melee?c.surfaceRange:c.centerRange)<=reach;
  if (aimed && inReach(aimed)) return {match:aimed,automatic:false};
  const reachable=candidates.filter(inReach);
  const other=aimed && chooseScreenTarget(point,reachable,tolerance);
  if (other) return {match:other,automatic:false};
  if (controls && preferred) {
    const previous=reachable.find(c=>c.enemy===preferred);
    if (previous) return {match:previous,automatic:true};
  }
  let nearest=null;
  for (const c of reachable) {
    if (!controls && c.surfaceRange>closeReach) continue;
    if (!nearest || c.surfaceRange<nearest.surfaceRange ||
        (c.surfaceRange===nearest.surfaceRange && c.depth<nearest.depth)) nearest=c;
  }
  return nearest?{match:nearest,automatic:true}:{match:aimed,automatic:false};
}
