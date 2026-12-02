import { buildingStyle, districtPalette, treeForm } from '../mapped/spatial.js';
import { pixelFace, profiles, projectShadow } from '../lighting.js';
import { depth, polygonPath } from './projection.js';
import { pixelBridge } from './bridge.js';

const canopy = ['#385a49','#456845','#59744c','#6c7955'];
const treeCels = [
  '000222000','002333200','023443320','234444432','233444332',
  '223343322','022333220','012222210','001111100','000171000','000171000','000171000',
];

function pointsPath(ctx, points) {
  ctx.beginPath();
  points.forEach(([x,y],index) => index ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
  ctx.closePath();
}
function segment(pointA, pointB, factor) {
  return [pointA[0]+(pointB[0]-pointA[0])*factor, pointA[1]+(pointB[1]-pointA[1])*factor];
}

function edgeQuads(rings, camera, minY, maxY) {
  return rings.flatMap(ring => ring.slice(1).map((b,index) => {
    const a = ring[index];
    const normal = [b[1]-a[1],a[0]-b[0]];
    const mag = Math.hypot(...normal);
    return { a,b,normal:mag?normal.map(value=>value/mag):[0,0],
      depth:depth(a)+depth(b), quad:[camera.project(...a,minY),camera.project(...b,minY),
        camera.project(...b,maxY),camera.project(...a,maxY)] };
  })).sort((a,b)=>a.depth-b.depth);
}

function drawBlock(ctx, item, camera, dusk, bridge, water) {
  const minY = bridge ? item.deckY - 1.15 : item.baseY;
  const maxY = bridge ? item.deckY : item.baseY + item.heightM;
  const palette = bridge ? { facade:'#8e8d7c', roof:'#858477', trim:'#c7b78e' } : districtPalette[buildingStyle(item)];
  const sun = profiles[dusk ? 'dusk' : 'day'].sun.position;
  for (const edge of edgeQuads([item.ring,...item.holes],camera,minY,maxY)) {
    const front = (edge.normal[0]+edge.normal[1]) >= -.03;
    if (!front) continue;
    const light = (edge.normal[0]*sun[0]+edge.normal[1]*sun[2])/Math.hypot(sun[0],sun[2]);
    ctx.fillStyle = pixelFace(palette.facade,.33+Math.max(0,light)*.67,dusk);
    pointsPath(ctx,edge.quad);ctx.fill();
    const [a,b,c,d] = edge.quad;
    if (!bridge && camera.scale > .22) {
      const length = Math.hypot(b[0]-a[0],b[1]-a[1]);
      const rows = Math.min(12, Math.floor((maxY-minY) / 3.15));
      const columns = Math.min(18,Math.floor(length/3.6));
      for(let floor=0;floor<rows;floor++) {
        const y=(floor+.47)/rows;
        const start=segment(a,d,y), end=segment(b,c,y);
        for(let col=0;col<columns;col++){
          const [x,py]=segment(start,end,(col+.5)/columns);
          const lit = dusk && (col + floor) % 3 === 0;
          ctx.fillStyle=lit?'#dfb67d':'#414f4e';
          ctx.fillRect(Math.floor(x),Math.floor(py),camera.scale>.55?2:1,Math.max(1,Math.round(camera.scale*2)));
          if (camera.scale > .48 && (lit || (light > .15 && (col + floor * 3) % 4 === 0))) {
            ctx.fillStyle = lit ? '#f0ce94' : pixelFace('#8ea9a4', light, dusk);
            ctx.fillRect(Math.floor(x), Math.floor(py), 1, 1);
          }
        }
      }
    }
  }
  polygonPath(ctx,item,camera.project,()=>maxY);
  ctx.fillStyle=pixelFace(palette.roof,.9,dusk);ctx.fill('evenodd');
  ctx.strokeStyle=pixelFace(palette.trim,.6,dusk);ctx.lineWidth=bridge?1.4:.75;ctx.stroke();
  if (bridge) pixelBridge(ctx, item, camera, dusk, water);
}

const atlas=new Map();
function treeCel(variant,dusk){
  const key=variant+':'+dusk;
  if(atlas.has(key))return atlas.get(key);
  const canvas=document.createElement('canvas');canvas.width=9;canvas.height=12;
  const context=canvas.getContext('2d');
  const hues=['','#36483c',canopy[variant],'#78925c','#a0a578','','','#665849'];
  for(const [row,cel] of treeCels.entries())for(const [col,shade] of [...cel].entries()){
    if(shade==='0')continue;
    const hue=hues[Number(shade)];context.fillStyle=dusk?pixelFace(hue,.24,true):hue;
    context.fillRect(col,row,1,1);
  }
  atlas.set(key,canvas);
  return canvas;
}
function tree(ctx, feature, camera, dusk) {
  const form=treeForm(feature);
  const [px,py]=camera.project(...feature.point,feature.baseY);
  const height=Math.max(3,Math.round(form.height*camera.scale*1.18));
  const width=Math.max(2,Math.round(form.radius*camera.scale*2.9));
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(treeCel(form.variant,dusk),Math.round(px-width/2),Math.round(py-height),width,height);
}

export function pixelObjects(ctx, data, camera, ground, dusk) {
  const light=profiles[dusk?'dusk':'day'];
  const shapes = [
    ...data.structures.buildings.map(feature=>({ feature, kind:'building' })),
    ...data.mobility.bridges.map(feature=>({ feature, kind:'bridge' })),
    ...data.vegetation.trees.map(feature=>({ feature, kind:'tree' })),
  ];
  shapes.sort((a,b)=>depth(a.feature.point)-depth(b.feature.point));
  ctx.fillStyle=light.pixels.cast;
  for (const { feature, kind } of shapes) {
    if (kind === 'bridge') continue;
    if (kind === 'tree') {
      const [x,z]=feature.point;
      const form=treeForm(feature);
      const [tx,tz]=projectShadow(x,z,form.height*.65,light.sun.position);
      const [px,py]=camera.project(tx,tz,ground(tx,tz)+.16);
      ctx.beginPath();
      ctx.ellipse(px,py,Math.max(1,form.radius*camera.scale*1.55),Math.max(.6,form.radius*camera.scale*.75),.2,0,Math.PI*2);
      ctx.fill();
    } else {
      polygonPath(ctx,feature,(x,z)=>{
        const [sx,sz]=projectShadow(x,z,feature.heightM*.72,light.sun.position);
        return camera.project(sx,sz,ground(sx,sz)+.12);
      },()=>0);
      ctx.fill('evenodd');
    }
  }
  for (const { feature, kind } of shapes) {
    if(kind==='tree') tree(ctx,feature,camera,dusk);
    else drawBlock(ctx,feature,camera,dusk,kind==='bridge',data.surface.water);
  }
}
