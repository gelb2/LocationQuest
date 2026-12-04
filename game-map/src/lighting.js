import profiles from './lighting-profile.json' with { type:'json' };

export { profiles };

/** Light of the surveyed region at one time of day. The sun stands up and to the left of a camera that looks along [x, z].
 * Seen from above, the whole map has a higher sun and lighter shadows. */
export function regionLight(time, { along: [x, z] = [-.67, -.74], shift = 0, raise = 0, above = false } = {}) {
  const profile = profiles.region[time], own = above ? profile.above : {};
  const sun = { ...profile.sun, ...own.sun }, height = (sun.height + raise) * Math.PI / 180;
  sun.turn = Math.atan2(z, x) - (sun.side + shift) * Math.PI / 180;
  sun.position = [Math.cos(sun.turn) * Math.cos(height), Math.sin(height), Math.sin(sun.turn) * Math.cos(height)];
  return { ...profile, sun, sky: { ...profile.sky, ...own.sky } };
}

export function projectShadow(x,z,height,[sunX,sunY,sunZ]){
  return [x-height*sunX/sunY,z-height*sunZ/sunY];
}

export function pixelFace(color,dot,dusk){
  const hex=Number.parseInt(color.slice(1),16);
  const direct=Math.max(0,dot);
  const scale=(dusk?.85:.76)+direct*(dusk?.33:.47);
  const warmth=dusk?[10,3,-2]:[6,4,0];
  return '#'+[16,8,0].map((bits,index)=>{
    const value=Math.round(((hex>>bits)&255)*scale+warmth[index]*direct);
    return Math.min(255,Math.max(0,value)).toString(16).padStart(2,'0');
  }).join('');
}
