import {
  benches, bridge, bridgeHeight, buildings, lanes, lights, northWalk,
  parkPath, parks, points, river, riverZ, routeProfile, seeded, southWalk, terrace, trail, trees, width,
} from './layout.js';
import { paintGround, pixelFootY, projectPixel as XY } from './pixel-land.js';
import { pixelFace, profiles, projectShadow } from './lighting.js';
import { foamCount, sampleFoam } from './river-foam.js';

const ART_WIDTH=780;
const ART_HEIGHT=480;
const palette={
  map:'#25302e', ground:'#5f6550', bank:'#53604a',
  shore:'#9b9071', shadow:'#333f39', water:'#274950', current:'#3b6569',
  shimmer:'#6c9792', curb:'#b0a186', path:'#918371', road:'#525758',
  edge:'#202b2d', orange:'#d4a454', bright:'#eadcaa',
};
const treeColors=[['#263e36','#435345','#6a7250'],['#303e36','#536352','#81865b'],
  ['#333e32','#63644a','#948455'],['#33433b','#5e7054','#8c8d59']];
const visibleRiver=[
  [-235,river[0][1]-5],...river,[235,river.at(-1)[1]+15],
];
const routePixels=routeProfile.map(([x,z,height])=>XY(x,z,height+1));

function shape(ctx,points,fill,stroke) {
  ctx.beginPath();
  points.forEach(([x,y],index)=>index ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
  ctx.closePath();
  ctx.fillStyle=fill;ctx.fill();
  if (stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}
}
function line(ctx,points,color,w) {
  ctx.beginPath();points.forEach(([x,y],i)=>i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
  ctx.strokeStyle=color;ctx.lineWidth=w;ctx.lineJoin='miter';ctx.stroke();
}
function rectAt(ctx,x,z,w,d,fill) {
  shape(ctx,[XY(x-w/2,z-d/2),XY(x+w/2,z-d/2),XY(x+w/2,z+d/2),XY(x-w/2,z+d/2)],fill);
}
function deckPoints(x,z,w,d,y=0) {
  return [[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2]].map(([px,pz])=>XY(px,pz,y));
}
function box(ctx,b,skyNormal,dusk) {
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
function tree(ctx,t) {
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
function lamp(ctx,x,z) {
  const [px,py]=XY(x,z);
  ctx.fillStyle='#343f3b';ctx.fillRect(px,py-12,2,12);
  ctx.fillRect(px,py-12,5,2);ctx.fillStyle='#f1c57d';ctx.fillRect(px+2,py-11,4,2);
}
function riverContour(w) {
  const north=visibleRiver.map(([x,z])=>XY(x,z-w));
  const south=visibleRiver.slice().reverse().map(([x,z])=>XY(x,z+w));
  return [...north,...south];
}

function drawWaterReflection(ctx,profile,dusk){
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

function castMapShadows(ctx,profile){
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

function bridgeLayer(ctx) {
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
function drawLandscape(ctx,dusk) {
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

export function makePixelMap(host,pick,releaseFollow) {
  const canvas=document.createElement('canvas');
  const ctx=canvas.getContext('2d');
  const art=document.createElement('canvas');
  art.width=ART_WIDTH;art.height=ART_HEIGHT;
  const artCtx=art.getContext('2d');
  canvas.setAttribute('aria-label','경안천 픽셀 게임 지도');
  canvas.setAttribute('role','img');
  if(!ctx || !artCtx)throw new Error('2D 지도를 열 수 없습니다.');
  host.append(canvas);
  let zoom=1, offsetX=0, offsetY=0, selected=0, player=trail[0], follow=false, gesture=null,dpr=1, destroyed=false;
  const activePointers=new Map();
  const subscriptions=new AbortController();
  const listen=(event,fn,options={})=>canvas.addEventListener(event,fn,{...options,signal:subscriptions.signal});
  let scale=1, baseX=0, baseY=0, dirty=true;
  let stride=0;
  let dusk=false,foamTime=0,foamStep=0;
  const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const foamPositions=new Float32Array(foamCount*3);
  const foamAlphas=new Float32Array(foamCount);
  if(!reduceMotion)sampleFoam(0,foamPositions,foamAlphas);
  const markers=points.map(({at})=>{const [x,z]=trail[at];return XY(x,z,bridgeHeight(x,z)+4);});
  drawLandscape(artCtx,false);
  const fit=()=>{
    const fullWidth=canvas.width/ART_WIDTH;
    const fullHeight=canvas.height/ART_HEIGHT;
    return Math.max(.28,Math.min(fullWidth*1.1,fullHeight*1.09));
  };
  function frame(dt=0){
    if(destroyed)return;
    if(!reduceMotion && dt){
      foamTime+=dt;foamStep+=dt;
      if(foamStep>=1/30){
        sampleFoam(foamTime,foamPositions,foamAlphas);
        foamStep%=1/30;
        dirty=true;
      }
    }
    if(!dirty)return;
    dirty=false;
    scale=fit()*zoom;
    const [px,py]=XY(...player,bridgeHeight(...player));
    baseX=(canvas.width-ART_WIDTH*scale)/2+offsetX;
    baseY=(canvas.height-ART_HEIGHT*scale)/2+offsetY;
    if(follow){baseX=canvas.width*.5-px*scale;baseY=canvas.height*.58-py*scale;}
    ctx.fillStyle=palette.map;ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.save();ctx.translate(Math.round(baseX),Math.round(baseY));ctx.scale(scale,scale);
    ctx.imageSmoothingEnabled=false;ctx.drawImage(art,0,0);
    if(!reduceMotion){
      ctx.save();ctx.fillStyle=dusk?'#a1b3a9':'#c9d6bd';
      for(let i=0;i<foamCount;i++){
        const [x,y]=XY(foamPositions[i*3],foamPositions[i*3+2]);
        ctx.globalAlpha=foamAlphas[i];
        ctx.fillRect(x,y,2+i%4,1);
      }
      ctx.restore();
    }
    ctx.save();ctx.setLineDash([7,4]);
    line(ctx,routePixels,'#27363a',6);line(ctx,routePixels,'#c5a767',3);ctx.restore();
    markers.forEach(([x,y],i)=>{
      const r=i===selected?7:6;
      shape(ctx,[[x,y-r],[x+r,y],[x,y+r],[x-r,y]],i===selected?'#fac84d':'#d0c194',palette.edge);
      ctx.fillStyle=palette.edge;ctx.fillRect(x-1,y-1,2,2);
    });
    ctx.fillStyle=(dusk?profiles.dusk:profiles.day).pixels.contact;ctx.fillRect(px-4,py-1,8,3);
    ctx.fillStyle='#2a3338';ctx.fillRect(px-3,py-12,6,7);
    const swing=Math.round(Math.sin(stride*1.02)*2);
    ctx.fillRect(px-3,py-4+swing,2,4);ctx.fillRect(px+1,py-4-swing,2,4);
    ctx.fillStyle='#e7b56b';ctx.fillRect(px-2,py-11,4,5);
    ctx.fillStyle='#e2c498';ctx.fillRect(px-2,py-15,4,4);
    ctx.fillStyle='#e6d3a1';ctx.fillRect(px-2,py-16,4,2);
    ctx.restore();
  }
  const resize=new ResizeObserver(()=>{
    const rect=host.getBoundingClientRect();dpr=Math.min(2,devicePixelRatio);
    canvas.width=Math.max(1,Math.round(rect.width*dpr));canvas.height=Math.max(1,Math.round(rect.height*dpr));dirty=true;frame();
  });
  resize.observe(host);
  const pinch=()=>{
    const [first,second]=activePointers.values();
    if(!second)return null;
    return {
      x:(first.x+second.x)/2,y:(first.y+second.y)/2,
      length:Math.hypot(first.x-second.x,first.y-second.y),
    };
  };
  listen('pointerdown',event=>{
    activePointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
    canvas.setPointerCapture(event.pointerId);
    gesture={x:event.clientX,y:event.clientY,moved:activePointers.size>1};
  });
  listen('pointermove',event=>{
    if(!gesture || !activePointers.has(event.pointerId))return;
    const before=pinch();
    activePointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
    const after=pinch();
    if(before?.length>2 && after?.length>2){
      if(follow)releaseFollow();
      follow=false;
      offsetX+=(after.x-before.x)*dpr;offsetY+=(after.y-before.y)*dpr;
      adjust(after.length/before.length);
      return;
    }
    const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y;
    if(!gesture.moved&&Math.hypot(dx,dy)<3)return;
    gesture={x:event.clientX,y:event.clientY,moved:true};
    if(follow)releaseFollow();
    follow=false;
    offsetX+=dx*dpr;offsetY+=dy*dpr;dirty=true;frame();
  });
  const release=event=>{
    activePointers.delete(event.pointerId);
    const [remaining]=activePointers.values();
    gesture=remaining?{...remaining,moved:true}:null;
  };
  listen('pointerup',event=>{
    const tap=gesture&&!gesture.moved&&activePointers.size===1;
    release(event);
    if(!tap)return;
    const rect=canvas.getBoundingClientRect();
    const x=(event.clientX-rect.left)*dpr,y=(event.clientY-rect.top)*dpr;
    const hit=markers.map(([mx,my],index)=>[Math.hypot(x-baseX-mx*scale,y-baseY-my*scale),index])
      .sort(([a],[b])=>a-b)[0];
    if(hit[0]<=24*dpr)pick(hit[1]);
  });
  listen('pointercancel',release);
  const adjust=(factor)=>{zoom=Math.min(2.7,Math.max(.65,zoom*factor));dirty=true;frame();};
  listen('wheel',event=>{event.preventDefault();adjust(event.deltaY<0?1.09:1/1.09);},{passive:false});
  return {
    frame, zoom:adjust, reset(){zoom=1;offsetX=0;offsetY=0;follow=false;dirty=true;frame();},
    detailView(){
      zoom=1.9;
      const [x,y]=XY(...player,bridgeHeight(...player));
      const nextScale=zoom*fit();
      offsetX=(ART_WIDTH/2-x)*nextScale;
      offsetY=(ART_HEIGHT/2-y)*nextScale+canvas.height*.07;
      dirty=true;
    },
    update(position,index,shouldFollow){
      dirty ||= position[0]!==player[0] || position[1]!==player[1] || selected!==index || follow!==shouldFollow;
      const step=Math.hypot(position[0]-player[0],position[1]-player[1]);
      if(step>.01)stride+=step;
      else if(stride){stride=0;dirty=true;}
      player=position;selected=index;follow=shouldFollow;
    },
    light(isDusk){dusk=isDusk;drawLandscape(artCtx,dusk);dirty=true;frame();},
    destroy(){destroyed=true;resize.disconnect();subscriptions.abort();canvas.remove();},
  };
}
