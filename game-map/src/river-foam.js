import { bridge, riverZ, seeded, width } from './layout.js';
import { profiles } from './lighting.js';

const {capacity,seed,length,opacity}=profiles.foam;
const sample=seeded(seed);
const reserved=bridge.width/2+3;
const streaks=Array.from({length:capacity},(_,index)=>{
  const left=index%4<2;
  const start=left?-145:bridge.x+reserved;
  const end=left?bridge.x-reserved:145;
  return {
    x:start+sample()*(end-start-length*2),phase:sample(),period:2.4+sample()*4,
    edge:index%2===0?-1:1,inset:1.1+sample()*4.1,speed:.55+sample()*.45,
  };
});

export const foamCount=streaks.length;
/** 거품 하나가 사라질 때까지 옮겨 가는 거리의 한도(m). */
export const foamDrift=length*2+1;

// Reuse fixed arrays. A streak moves a few units then fades before it restarts.
export function sampleFoam(seconds,positions,alphas){
  for(const [index,streak] of streaks.entries()){
    const age=(seconds/streak.period+streak.phase)%1;
    const x=streak.x+age*length*streak.speed;
    const z=riverZ(x)+streak.edge*(width-streak.inset-Math.sin(age*Math.PI)*.72);
    const offset=index*3;
    positions[offset]=x;
    positions[offset+1]=profiles.water.height+.19;
    positions[offset+2]=z;
    alphas[index]=Math.sin(age*Math.PI)**2*opacity;
  }
}
