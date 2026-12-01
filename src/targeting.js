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
