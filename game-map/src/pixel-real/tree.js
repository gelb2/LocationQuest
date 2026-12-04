import { treeForm } from '../mapped/spatial.js';
import { profiles } from '../lighting.js';
import { pixelFace } from './evening-paint.js';

const canopy = ['#385a49','#456845','#59744c','#6c7955'];
const treeCels = [
  '000222000','002333200','023443320','234444432','233444332',
  '223343322','022333220','012222210','001111100','000171000','000171000','000171000',
];

const atlas=new Map();
function treeCel(variant,dusk){
  const key=variant+':'+dusk;
  if(atlas.has(key))return atlas.get(key);
  const canvas=document.createElement('canvas');canvas.width=9;canvas.height=12;
  const context=canvas.getContext('2d');
  const hues=['','#344638',canopy[variant],'#738d5c','#a4ab73','','','#665849'];
  const sun = profiles[dusk ? 'dusk' : 'day'].sun.position;
  for(const [row,cel] of treeCels.entries())for(const [col,shade] of [...cel].entries()){
    if(shade==='0')continue;
    const side = (4 - col) * .15 + (5 - row) * .096;
    const direct = Math.max(0, Math.min(1, .33 + side * (sun[1] / 115 + .26)));
    context.fillStyle = pixelFace(hues[Number(shade)], direct, dusk);
    context.fillRect(col,row,1,1);
  }
  atlas.set(key,canvas);
  return canvas;
}
export function drawTree(ctx, feature, camera, dusk) {
  const form=treeForm(feature);
  const [px,py]=camera.project(...feature.point,feature.baseY);
  const height=Math.max(3,Math.round(form.height*camera.scale*1.18));
  const width=Math.max(2,Math.round(form.radius*camera.scale*2.9));
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(treeCel(form.variant,dusk),Math.round(px-width/2),Math.round(py-height),width,height);
}
