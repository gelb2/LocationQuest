import { projectPixel as XY } from '../pixel-land.js';

export const ART_WIDTH=780;
export const ART_HEIGHT=480;
export const palette={
  map:'#25302e', ground:'#5f6550', bank:'#53604a',
  shore:'#9b9071', shadow:'#333f39', water:'#274950', current:'#3b6569',
  shimmer:'#6c9792', curb:'#b0a186', path:'#918371', road:'#525758',
  edge:'#202b2d', orange:'#d4a454', bright:'#eadcaa',
};
export function shape(ctx,points,fill,stroke) {
  ctx.beginPath();
  points.forEach(([x,y],index)=>index ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
  ctx.closePath();
  ctx.fillStyle=fill;ctx.fill();
  if (stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}
}
export function line(ctx,points,color,w) {
  ctx.beginPath();points.forEach(([x,y],i)=>i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
  ctx.strokeStyle=color;ctx.lineWidth=w;ctx.lineJoin='miter';ctx.stroke();
}
export function rectAt(ctx,x,z,w,d,fill) {
  shape(ctx,[XY(x-w/2,z-d/2),XY(x+w/2,z-d/2),XY(x+w/2,z+d/2),XY(x-w/2,z+d/2)],fill);
}
export function deckPoints(x,z,w,d,y=0) {
  return [[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2]].map(([px,pz])=>XY(px,pz,y));
}
