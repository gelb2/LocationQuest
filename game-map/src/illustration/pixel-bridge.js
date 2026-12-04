import { bridge, bridgeHeight } from '../layout.js';
import { projectPixel as XY } from '../pixel-land.js';
import { line, palette, shape } from './pixel-shapes.js';

export function bridgeLayer(ctx) {
  const x=bridge.x,min=bridge.z-bridge.length/2,max=bridge.z+bridge.length/2;
  const left=x-bridge.width/2,right=x+bridge.width/2;
  ctx.save();
  for (const z of [min+12,max-12]){
    shape(ctx,[XY(left-1,z,0),XY(right+1,z,0),XY(right+1,z,4),XY(left-1,z,4)],'#6b6d59',palette.edge);
  }
  for(let z=min;z<max;z+=2){
    const next=Math.min(z+2,max),y=bridgeHeight(x,z)+1,y2=bridgeHeight(x,next)+1;
    shape(ctx,[XY(left,z,y),XY(right,z,y),XY(right,next,y2),XY(left,next,y2)],z%4===Math.floor(min)%4?'#898378':'#a99b81');
  }
  for(const edge of [left,right]) {
    const rail=Array.from({length:32},(_,i)=>{const z=min+2*i;return XY(edge,z,bridgeHeight(edge,z)+5);});
    line(ctx,rail,'#bca388',2);
    line(ctx,rail.map(([px,py])=>[px,py+2]),'#695e53',1);
    for(let i=0;i<rail.length;i+=3){
      const [px,py]=rail[i];ctx.fillStyle='#806e5d';ctx.fillRect(px,py,2,5);
    }
  }
  ctx.restore();
}
