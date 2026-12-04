import profiles from './lighting-profile.json' with { type:'json' };

export { profiles };

/** Light of the surveyed region. It keeps the sun position of the shared profile. */
export function regionLight(dusk) {
  const name = dusk ? 'dusk' : 'day', shared = profiles[name], own = profiles.region[name];
  return { ...shared, ...own, sun: { ...shared.sun, ...own.sun } };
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
