import { bridgeHeight, points, routeProfile, trail } from './layout.js';
import { projectPixel as XY } from './pixel-land.js';
import { profiles } from './lighting.js';
import { foamCount, sampleFoam } from './river-foam.js';
import { drawLandscape } from './illustration/pixel-landscape.js';
import { ART_WIDTH, ART_HEIGHT, line, palette, shape } from './illustration/pixel-shapes.js';

const routePixels=routeProfile.map(([x,z,height])=>XY(x,z,height+1));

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
