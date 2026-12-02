import { objectContacts } from '../mapped/contact-shapes.js';
import { shoreline } from '../mapped/shoreline.js';
import { shoreDetails } from '../mapped/shore-details.js';
import { pixelShoreDetails } from './shore-detail.js';
import { groundSampler } from '../mapped/spatial.js';
import { mapFit, pixelProjection, unprojectDrag } from './projection.js';
import { pixelTerrain } from './terrain.js';
import { loadPixelSurfaces } from './surfaces.js';
import { makePixelWater } from './water.js';
import { pixelObjects } from './objects.js';
import { paintCastShadows } from './cast-shadows.js';

export async function makePixelScene(stage, data, select, signal) {
  const materials = await loadPixelSurfaces();
  signal?.throwIfAborted();
  const canvas = document.createElement('canvas');
  canvas.className='real-pixel';
  canvas.setAttribute('aria-label','경안천 2D 지형');
  stage.append(canvas);
  const ctx=canvas.getContext('2d',{alpha:false});
  const base=document.createElement('canvas');
  const foreground=document.createElement('canvas');
  const shadowMask=document.createElement('canvas');
  const ground=groundSampler(data.elevation);
  const places=data.places.landmarks;
  const shore = shoreDetails(data);
  const contacts = objectContacts(data);
  const banks = shoreline(data.surface.water, data.manifest.bounds);
  const paintWater = makePixelWater(data.surface.water, banks, data.manifest.bounds, data.elevation.waterY, materials);
  const [x0,z0,x1,z1]=data.manifest.bounds;
  const center=[(x0+x1)/2,(z0+z1)/2];
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let focus=[...center], zoom=1, active=null, dusk=false, dirty=true, drag=null, raf, last=0, camera;
  let labels=[];
  const clamp=()=>{focus[0]=Math.max(x0,Math.min(x1,focus[0]));focus[1]=Math.max(z0,Math.min(z1,focus[1]));};
  function resize(){
    const box=stage.getBoundingClientRect();
    const ratio=Math.min(1,Math.max(.5,650/Math.max(box.width,1)));
    canvas.width=base.width=foreground.width=shadowMask.width=Math.max(2,Math.round(box.width*ratio));
    canvas.height=base.height=foreground.height=shadowMask.height=Math.max(2,Math.round(box.height*ratio));
    dirty=true;
  }
  const observer=new ResizeObserver(resize);
  observer.observe(stage);
  resize();
  function markers(){
    labels=places.map((place,index)=>{
      const [x,z]=place.point;
      const [px,py]=camera.project(x,z,place.baseY+4);
      const chosen=active===place.id;
      ctx.save();ctx.translate(Math.round(px),Math.round(py));
      ctx.beginPath();ctx.moveTo(0,-7);ctx.lineTo(7,0);ctx.lineTo(0,7);ctx.lineTo(-7,0);ctx.closePath();
      ctx.fillStyle=chosen?'#fac84d':'#e9dfaf';ctx.fill();
      ctx.lineWidth=2;ctx.strokeStyle='#172c31';ctx.stroke();
      if(chosen){
        ctx.font='700 10px system-ui';
        const length=Math.ceil(ctx.measureText(place.title).width);
        ctx.fillStyle='#172c31';ctx.fillRect(-length/2-4,-24,length+8,14);
        ctx.fillStyle='#f6f9f6';ctx.textAlign='center';ctx.fillText(place.title,0,-13);
      }
      ctx.restore();
      return {index,px,py};
    });
  }
  function redraw(){
    const scale=mapFit(data.manifest.bounds,canvas.width,canvas.height)*zoom;
    camera={canvas,scale,project:pixelProjection(canvas.width,canvas.height,focus,scale)};
    const groundCtx=base.getContext('2d',{alpha:false});
    const objects=foreground.getContext('2d');
    objects.clearRect(0,0,foreground.width,foreground.height);
    pixelTerrain(groundCtx, data, camera, ground, dusk, materials, banks, contacts);
    paintCastShadows(groundCtx, shadowMask.getContext('2d'), data, camera, ground, dusk);
    paintWater(groundCtx,camera,0,dusk,false);
    pixelShoreDetails(objects,shore,ground,camera,dusk);
    pixelObjects(objects,data,camera,dusk);
    dirty=false;
  }
  function frame(now){
    if(!document.hidden && (dirty || (!reduced && now-last>=64))){
      if(dirty)redraw();
      ctx.imageSmoothingEnabled=false;ctx.drawImage(base,0,0);
      if(!reduced)paintWater(ctx,camera,now,dusk,true);
      ctx.drawImage(foreground,0,0);markers();last=now;
    }
    raf=requestAnimationFrame(frame);
  }
  raf=requestAnimationFrame(frame);
  canvas.addEventListener('pointerdown',event=>{
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,travel:0};
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove',event=>{
    if(drag?.id!==event.pointerId || !camera)return;
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    drag.x=event.clientX;drag.y=event.clientY;drag.travel+=Math.hypot(dx,dy);
    if(drag.travel<4)return;
    const factor=canvas.width/canvas.clientWidth;
    const offset=unprojectDrag(dx*factor,dy*factor,camera.scale);
    focus[0]-=offset[0];focus[1]-=offset[1];clamp();dirty=true;
  });
  canvas.addEventListener('pointerup',event=>{
    if(drag?.id!==event.pointerId)return;
    if(drag.travel<4){
      const box=canvas.getBoundingClientRect();
      const px=(event.clientX-box.left)*canvas.width/box.width;
      const py=(event.clientY-box.top)*canvas.height/box.height;
      const closest=labels.map(label=>({...label,distance:Math.hypot(px-label.px,py-label.py)}))
        .sort((a,b)=>a.distance-b.distance)[0];
      if(closest?.distance<=24*canvas.width/box.width)select(closest.index);
    }
    drag=null;
  });
  canvas.addEventListener('pointercancel',()=>{drag=null;});
  return {
    focus(place){focus=[...place.point];active=place.id;zoom=Math.max(zoom,2.25);dirty=true;},
    zoom(factor){zoom=Math.min(8,Math.max(.65,zoom*factor));dirty=true;},
    reset(){focus=[...center];zoom=1;dirty=true;},
    detailView(){zoom=Math.max(zoom,3);dirty=true;},
    light(value){dusk=value;dirty=true;},
    destroy(){observer.disconnect();cancelAnimationFrame(raf);canvas.remove();},
  };
}
