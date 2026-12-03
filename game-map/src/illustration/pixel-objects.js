import { seeded } from '../layout.js';
import { pixelFace } from '../lighting.js';
import { projectPixel as XY } from '../pixel-land.js';
import { deckPoints, line, palette, shape } from './pixel-shapes.js';

const treeColors=[['#263e36','#435345','#6a7250'],['#303e36','#536352','#81865b'],
  ['#333e32','#63644a','#948455'],['#33433b','#5e7054','#8c8d59']];
export function box(ctx,b,skyNormal,dusk) {
  const y0=0;
  const ground=deckPoints(b.x,b.z,b.w,b.d,y0);
  const roof=deckPoints(b.x,b.z,b.w,b.d,b.h+y0);
  shape(ctx,[ground[1],ground[2],roof[2],roof[1]],pixelFace(b.color,skyNormal[0],dusk),palette.edge);
  shape(ctx,[ground[2],ground[3],roof[3],roof[2]],pixelFace(b.color,skyNormal[2],dusk),palette.edge);
  shape(ctx,roof,pixelFace('#636d62',skyNormal[1],dusk),palette.edge);
  const trim=deckPoints(b.x,b.z,b.w-1.2,b.d-1.2,b.h+y0+.2);
  line(ctx,[...trim,trim[0]],'#a49c80',1);
  ctx.save();
  ctx.beginPath();
  roof.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  ctx.closePath();ctx.clip();
  const chip=seeded(Math.floor((b.x+143)*19+b.h));
  const [rx,ry]=XY(b.x,b.z,b.h+y0);
  for(let n=0;n<140;n++){
    ctx.fillStyle=chip()>.4?'#b5a88b48':'#273c364f';
    ctx.fillRect(rx+Math.floor((chip()-.5)*b.w*2.4),ry+Math.floor((chip()-.5)*b.d*2),1+Math.floor(chip()*3),1);
  }
  ctx.restore();
  const vents=b.type==='tower'?3:2;
  for(let i=0;i<vents;i++){
    const x=b.x-b.w*.29+i*b.w*.22;
    const z=b.z-b.d*.12;
    shape(ctx,deckPoints(x,z,2.9,2.3,b.h+y0+.6),'#404d47','#b0a584');
    const [vx,vy]=XY(x,z,b.h+y0+1.3);
    ctx.fillStyle='#887b67';ctx.fillRect(vx-1,vy-1,3,2);
  }
  const columns=Math.floor(b.w/4);
  for (let floor=4;floor<b.h-2;floor+=5){
    for(let col=0;col<columns;col++){
      const [wx,wy]=XY(b.x-b.w/2+2.8+col*3.8,b.z+b.d/2,floor+y0);
      ctx.fillStyle=col%3===1?'#526670':'#374647';ctx.fillRect(wx-2,wy-2,5,4);
      ctx.fillStyle='#afaa94';ctx.fillRect(wx-2,wy+2,5,1);
      if((floor+col)%3===0){
        ctx.fillStyle='#a39777';ctx.fillRect(wx-3,wy,7,1);ctx.fillRect(wx-3,wy,1,3);
      }
      if((floor+b.x+col)%5===0){ctx.fillStyle='#a49561';ctx.fillRect(wx+1,wy-1,2,2);}

    }
  }
  const d=b.z+b.d/2;
  for(let n=0;n<7;n++){
    const [x,y]=XY(b.x-b.w*.40+n*b.w*.125,d,.95+n%4*.55);
    ctx.fillStyle=n%2?'#4b4e3f':'#6d6655';ctx.fillRect(x,y,3,1);
  }
  if(b.type==='market'){
    const awning=b.x<-115?'#a3694b':b.x<-90?'#536e6c':'#9b7e48';
    for(let col=0;col<6;col++){
      const x=b.x-b.w/2+col*b.w/6;
      const next=x+b.w/6;
      shape(ctx,[XY(x,d,3.5),XY(next,d,3.5),XY(next,d+3.2,2.4),XY(x,d+3.2,2.4)],col%2? '#c6ae7e':awning,palette.edge);
    }
    for(let stall=-2;stall<=2;stall++){
      const [px,py]=XY(b.x+stall*3.55,d+2.65);
      ctx.fillStyle='#343d38';ctx.fillRect(px-2,py-4,5,4);
      ctx.fillStyle=stall%2?'#bf8c53':'#858651';ctx.fillRect(px-1,py-2,3,2);
      ctx.fillStyle='#e7be75';ctx.fillRect(px,py-2,1,1);
    }
    const [sx,sy]=XY(b.x,d,6.7);
    ctx.fillStyle='#272f2e';ctx.fillRect(sx-13,sy-3,26,6);
    ctx.fillStyle='#d5bc7c';
    for(let n=0;n<4;n++)ctx.fillRect(sx-9+n*5,sy-1,n%2?3:2,2);
  }
}
export function tree(ctx,t) {
  const [x,y]=XY(t.x,t.z);
  const s=Math.max(7,Math.round(t.size*2.65));
  const [dark,mid,light]=treeColors[t.tint];
  ctx.fillStyle='#493e32';ctx.fillRect(x-1,y-s+2,3,s-1);ctx.fillStyle='#827356';ctx.fillRect(x,y-s+5,1,s-4);
  const cy=y-s-1;
  shape(ctx,[[x-s,cy+2],[x-s,cy-3],[x-s+3,cy-3],[x-4,cy-8],[x+2,cy-10],[x+6,cy-6],[x+s-2,cy-5],[x+s,cy+2],[x+s-4,cy+6],[x+1,cy+9],[x-5,cy+8],[x-s+2,cy+5]],dark);
  shape(ctx,[[x-s+2,cy+1],[x-6,cy-5],[x+1,cy-8],[x+7,cy-5],[x+s-3,cy-3],[x+s-3,cy+2],[x+1,cy+5],[x-8,cy+4]],mid);
  shape(ctx,[[x-8,cy-1],[x-5,cy-5],[x,cy-6],[x+3,cy-5],[x+2,cy-3],[x-3,cy-2],[x-4,cy+1]],light);
  for(let i=0;i<8;i++){
    const lx=x-8+(i*7+Math.abs(t.x|0))%15,ly=cy-4+((i*5+Math.abs(t.z|0))%8);
    ctx.fillStyle=i%3===0?'#9a985e':i%3===1?dark:light;
    ctx.fillRect(lx,ly,i%2?2:1,1);
  }

}
export function lamp(ctx,x,z) {
  const [px,py]=XY(x,z);
  ctx.fillStyle='#343f3b';ctx.fillRect(px,py-12,2,12);
  ctx.fillRect(px,py-12,5,2);ctx.fillStyle='#f1c57d';ctx.fillRect(px+2,py-11,4,2);
}
