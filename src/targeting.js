// The combat engine applies reach at impact; pick by the same distance metric.
export function chooseCombatTarget(candidates,melee=false) {
  let best=null,bestRange=Infinity;
  for(const candidate of candidates){
    const range=melee?candidate.surfaceRange:candidate.centerRange;
    if(range<bestRange){best=candidate;bestRange=range;}
  }
  return best;
}
