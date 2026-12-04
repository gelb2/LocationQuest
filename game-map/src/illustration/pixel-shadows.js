import { buildings, trees, width } from '../layout.js';
import { projectShadow } from '../lighting.js';
import { projectPixel as XY } from '../pixel-land.js';
import { ART_WIDTH, ART_HEIGHT, deckPoints, shape } from './pixel-shapes.js';
import { riverContour } from './pixel-water.js';

export function castMapShadows(ctx,profile){
  ctx.save();
  const land=new Path2D();
  land.rect(0,0,ART_WIDTH,ART_HEIGHT);
  riverContour(width).forEach(([x,y],i)=>i?land.lineTo(x,y):land.moveTo(x,y));
  land.closePath();ctx.clip(land,'evenodd');
  for(const b of buildings){
    const ground=deckPoints(b.x,b.z,b.w,b.d);
    const [x,z]=projectShadow(b.x,b.z,b.h,profile.sun.position);
    const peak=deckPoints(x,z,b.w,b.d);
    const [lightX,,lightZ]=profile.sun.position;
    const leading=[lightZ>0,lightX<0,lightZ<0,lightX>0];
    ctx.beginPath();
    const outline=polygon=>{
      polygon.forEach(([px,py],i)=>i?ctx.lineTo(px,py):ctx.moveTo(px,py));
      ctx.closePath();
    };
    outline(peak);
    leading.forEach((casts,i)=>{
      if(!casts)return;
      const j=(i+1)%4;
      outline([ground[i],peak[i],peak[j],ground[j]]);
    });
    ctx.fillStyle=profile.pixels.cast;ctx.fill();
  }
  for(const t of trees){
    const [x,z]=projectShadow(t.x,t.z,t.size*1.32,profile.sun.position);
    const [nearX,nearY]=XY(t.x,t.z);
    const [farX,farY]=XY(x,z);
    const spread=Math.round(t.size*1.16);
    shape(ctx,[[nearX-2,nearY],[nearX+2,nearY+2],[farX+spread,farY+1],
      [farX+spread,farY-3],[farX-spread,farY-4],[farX-spread,farY]],profile.pixels.cast);
    ctx.fillStyle=profile.pixels.contact;
    ctx.fillRect(nearX-3,nearY-1,7,3);
  }
  ctx.restore();
}
