import {
  benches, buildings, lanes, lights, northWalk, parkPath, parks,
  riverZ, seeded, southWalk, terrace, trees, width,
} from '../layout.js';
import { profiles } from '../lighting.js';
import { paintGround, pixelFootY, projectPixel as XY } from '../pixel-land.js';
import { bridgeLayer } from './pixel-bridge.js';
import { box, lamp, tree } from './pixel-objects.js';
import { castMapShadows } from './pixel-shadows.js';
import { ART_WIDTH, ART_HEIGHT, deckPoints, line, palette, rectAt, shape } from './pixel-shapes.js';
import { drawWaterReflection, riverContour, visibleRiver } from './pixel-water.js';

export function drawLandscape(ctx,dusk) {
  const profile=dusk?profiles.dusk:profiles.day;
  const length=Math.hypot(...profile.sun.position);
  const skyNormal=profile.sun.position.map(v=>v/length);
  ctx.imageSmoothingEnabled=false;
  paintGround(ctx,ART_WIDTH,ART_HEIGHT);
  const sidings=[
    [[-183,-128],[-97,-98],[-28,-112],[13,-112],[13,-101],[67,-103],[161,-87]],
    [[-111,125],[-78,117],[-41,109],[-5,107],[39,125],[85,114],[157,99]],
  ];
  for(const edge of sidings){
    line(ctx,edge.map(([x,z])=>XY(x,z)),'#333d355e',16);
    line(ctx,edge.map(([x,z])=>XY(x,z)),'#777a575f',7);
    line(ctx,edge.map(([x,z])=>XY(x,z)),'#5f64516e',3);
  }

  const earth=seeded(1997);
  for(let i=0;i<78;i++){
    const x=(earth()-.5)*355,z=(earth()-.5)*270;
    const spread=5+earth()*33, depth=2+earth()*14;
    const warp=earth()*8;
    const color=['#3e4d3e43','#76815a4f','#93917037','#a5805944','#44564651'][i%5];
    shape(ctx,[[x-spread,z-1],[x-spread*.52,z-depth],[x+warp,z-depth*.75],[x+spread,z+warp*.19],
      [x+spread*.46,z+depth],[x-spread*.4,z+depth*.52]].map(([a,b])=>XY(a,b)),color);
  }
  for(let i=0;i<6000;i++){
    const x=(earth()-.5)*306,z=(earth()-.5)*203;
    const [px,py]=XY(x,z);
    ctx.fillStyle=['#89936b63','#b2ac7571','#293a396e','#53644c7d','#62726473','#b0bb8275'][Math.floor(earth()*6)];
    ctx.fillRect(px,py,earth()<.22?4:2,1);
  }
  for(const p of parks){
    const {x,z,w,h}=p;
    shape(ctx,[[x-w*.52,z-h*.11],[x-w*.37,z-h*.49],[x+w*.14,z-h*.50],[x+w*.48,z-h*.25],
      [x+w*.47,z+h*.40],[x+w*.12,z+h*.52],[x-w*.49,z+h*.23]].map(([a,b])=>XY(a,b)),'#758155');
  }
  for(const [x,z] of [[107,58],[46,70],[-86,72],[-42,59],[88,49],[-119,37]]){
    const [px,py]=XY(x,z);
    shape(ctx,[[px-13,py+4],[px-9,py-2],[px+3,py-3],[px+13,py+1],[px+11,py+5],[px-3,py+8]],'#586744');
    for(let n=0;n<14;n++){
      ctx.fillStyle=['#a89b5f','#b2956a','#d6b386'][n%3];
      ctx.fillRect(px-9+n*7%19,py+n*4%6,2,1);
    }
  }

  for(let i=0;i<1300;i++){
    const p=parks[i%parks.length];
    const [px,py]=XY(p.x+(earth()-.5)*p.w,p.z+(earth()-.5)*p.h);
    ctx.fillStyle=earth()>.5?'#697857':'#879067';ctx.fillRect(px,py,2,1);
  }
  shape(ctx,riverContour(width+6),palette.bank);
  shape(ctx,riverContour(width+3),palette.shore);
  shape(ctx,riverContour(width+1),'#536963');
  shape(ctx,riverContour(width),profile.pixels.water);
  drawWaterReflection(ctx,profile,dusk);
  for(let i=0;i<480;i++){
    const x=(earth()-.5)*300,z=riverZ(x)+(earth()-.5)*(width-2)*2;
    const [px,py]=XY(x,z);
    ctx.fillStyle=earth()>.92?palette.shimmer:palette.current;
    ctx.fillRect(px,py,2+Math.floor(earth()*8),1);
  }
  for(let x=-151;x<154;x+=3.5){
    for(const side of [-1,1]){
      const shore=riverZ(x)+side*(width+1.2);
      line(ctx,[XY(x,shore-1.2),XY(x+.8,shore+.7)],earth()>.47?'#5b6358':'#c1ad89',1);
    }
  }
  for(const offset of [-19,-16,16,19])line(ctx,visibleRiver.map(([x,z])=>XY(x,z+offset)),offset%2?'#84a197':'#536f6b',1);
  for(const road of lanes) {
    const pixels=road.map(([x,z])=>XY(x,z));
    line(ctx,pixels,palette.curb,12);
    line(ctx,pixels,'#646a66',9);
    ctx.save();ctx.setLineDash([7,7]);line(ctx,pixels,'#969784',1);ctx.restore();
  }
  for(const path of [northWalk,southWalk,parkPath,terrace]){
    const pixels=path.map(([x,z])=>XY(x,z));
    line(ctx,pixels,'#5b5a49',10);line(ctx,pixels,palette.curb,7);line(ctx,pixels,palette.path,3);
  }
  for(const b of buildings){
    const [u,v]=[b.x+3.4,b.z+3.3];
    rectAt(ctx,u,v,b.w+2,b.d+1,'#46534b');
  }
  for(const [x,z,angle] of [[-76,-43,0],[-27,-43,0],[3,27,1]]){
    for(let i=-3;i<=3;i++){
      const [px,py]=XY(x+(angle?i:.7*i),z+(angle?0:i*.85));
      ctx.fillStyle='#b6a587';ctx.fillRect(px,py,angle?1:4,angle?5:1);
    }
  }
  castMapShadows(ctx,profile);
  bridgeLayer(ctx);
  const [entryX,entryY]=XY(-102,-45,3.8);
  ctx.fillStyle='#263b36';ctx.fillRect(entryX-6,entryY-5,13,5);
  ctx.fillRect(entryX-5,entryY-1,2,5);ctx.fillRect(entryX+3,entryY-1,2,5);
  ctx.fillStyle='#d7bf7a';ctx.fillRect(entryX-4,entryY-4,3,2);ctx.fillRect(entryX+1,entryY-4,3,2);
  const shelter=(x,z)=>{
    const posts=[[x-5.8,z-3.8],[x+5.8,z-3.8],[x+5.8,z+3.8],[x-5.8,z+3.8]];
    for(const [rx,rz] of posts)line(ctx,[XY(rx,rz),XY(rx,rz,4.9)],'#554d3d',2);
    const cap=deckPoints(x,z,13.2,8.9,4.9);
    shape(ctx,cap,'#627264','#334740');
    for(let r=0;r<5;r++){
      const rz=z-3.8+r*1.6;
      line(ctx,[XY(x-6.4,rz,5),XY(x+6.4,rz,5)],r%2?'#739078':'#486353',1);
    }
    line(ctx,[cap[3],cap[2]],'#bca77c',1);
  };
  const objects=[
    ...buildings.map(item=>({y:pixelFootY(item.x-item.w/2,item.z+item.d/2),draw:()=>box(ctx,item,skyNormal,dusk)})),
    ...trees.map(item=>({y:pixelFootY(item.x,item.z),draw:()=>tree(ctx,item)})),
    ...lights.map(([x,z])=>({y:pixelFootY(x,z),draw:()=>lamp(ctx,x,z)})),
    {y:pixelFootY(61.2,83.8),draw:()=>shelter(67,80)},
    ...benches.map(([x,z])=>({y:pixelFootY(x,z),draw:()=>{
      const [px,py]=XY(x,z);ctx.fillStyle='#3d3e36';ctx.fillRect(px-5,py-1,11,2);
      ctx.fillStyle='#947956';ctx.fillRect(px-5,py-4,11,3);
      ctx.fillStyle='#bc9c6b';ctx.fillRect(px-4,py-4,9,1);
    }}))
  ].sort((a,b)=>a.y-b.y);
  objects.forEach(item=>item.draw());
  if(dusk){
    ctx.fillStyle=profile.pixels.veil;ctx.fillRect(0,0,ART_WIDTH,ART_HEIGHT);
    for(const [x,,z] of profiles.localLights){
      const [pX,pY]=XY(x,z);
      ctx.fillStyle='#e2b76c26';ctx.fillRect(pX-10,pY-2,21,5);
      ctx.fillStyle='#e2b76c1b';ctx.fillRect(pX-7,pY-4,15,9);
    }
    for(const [x,z] of lights){
      const [px,py]=XY(x,z);
      ctx.fillStyle='#f3c68343';ctx.fillRect(px-4,py-13,13,10);
      ctx.fillStyle='#f4d29a';ctx.fillRect(px+2,py-12,4,2);
    }
  }
}
