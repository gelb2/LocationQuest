import { river, riverZ, seeded, width } from '../layout.js';
import { profiles } from '../lighting.js';
import { projectPixel as XY } from '../pixel-land.js';

export const visibleRiver=[
  [-235,river[0][1]-5],...river,[235,river.at(-1)[1]+15],
];
export function riverContour(w) {
  const north=visibleRiver.map(([x,z])=>XY(x,z-w));
  const south=visibleRiver.slice().reverse().map(([x,z])=>XY(x,z+w));
  return [...north,...south];
}

export function drawWaterReflection(ctx,profile,dusk){
  const contour=riverContour(width);
  ctx.save();
  ctx.beginPath();
  contour.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  ctx.closePath();ctx.clip();
  ctx.globalCompositeOperation='lighter';
  const rng=seeded(82703);
  ctx.fillStyle=profile.pixels.reflection;
  const sunX=profile.sun.position[0]*.54;
  for(let i=0;i<104;i++){
    const x=sunX+(rng()-.5)*(i<44?40:75);
    const z=riverZ(x)+(rng()-.5)*width*1.83;
    const [px,py]=XY(x,z);
    ctx.globalAlpha=.034+rng()*(dusk?.17:.10);
    ctx.fillRect(px,py,1+Math.floor(rng()*8),1);
  }
  if(dusk){
    ctx.fillStyle=profiles.localLight.color;
    for(const [x,,originZ] of profiles.localLights){
      const center=riverZ(x);
      const bank=Math.sign(originZ-center);
      const distance=Math.abs(originZ-center)-width;
      if(distance>15)continue;
      for(let j=0;j<12;j++){
        const [px,py]=XY(x+(rng()-.5)*7,center+bank*(width-1-j*1.25));
        ctx.globalAlpha=(1-j/12)*.22;
        ctx.fillRect(px,py,1+Math.floor(rng()*5),1);
      }
    }
  }
  ctx.restore();
}
