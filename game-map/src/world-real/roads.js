import { GeometryBatch, addBatch } from './geometry.js';
import { roadLift } from './bridge-approach.js';
import { bikeLift, nearDeckSpacing } from './deck-clearance.js';
import { containsPoint } from '../mapped/polygon-coverage.js';

export function assembleRoads(group, { roads, bikePaths }, ground, mats, approach, clearance) {
  const streets=new GeometryBatch();
  const trails=new GeometryBatch();
  const bike=new GeometryBatch();
  const markings=new GeometryBatch();
  const pathsAt = clearance?.surface ?? ground;
  const pathSpacing = nearDeckSpacing(clearance?.box);
  for(const item of roads){
    const narrow=['cycleway','footway','steps','path','pedestrian'].includes(item.role);
    const link = approach?.links.find(join => join.roadId === item.id);
    const outline = link ? { ...item, ring: link.roadRing } : item;
    if (narrow) trails.floor(outline, (x, z) => pathsAt(x, z) + roadLift, pathSpacing);
    else streets.floor(outline, (x, z) => ground(x, z) + roadLift, link ? 3 : 18);
    if(item.widthM>=8)for(const line of item.centerlines??[]) streetMarks(markings,line,ground,link ? outline : undefined);
  }
  for (const item of bikePaths) bike.floor(item, (x, z) => pathsAt(x, z) + bikeLift, pathSpacing);
  addBatch(group,streets,mats.street);
  addBatch(group,trails,mats.trail);
  addBatch(group,bike,mats.bike);
  addBatch(group,markings,mats.paint);
}

function streetMarks(batch,path,ground,outline) {
  for(let i=1;i<path.length;i++) {
    const [ax,az]=path[i-1], [bx,bz]=path[i];
    const length=Math.hypot(bx-ax,bz-az);
    if (length<4) continue;
    const dx=(bx-ax)/length, dz=(bz-az)/length;
    const nx=dz*.17, nz=-dx*.17;
    for(let from=2;from<length-2;from+=8){
      const to=Math.min(length-1,from+3.3);
      const point=(along,sign)=>{
        const x=ax+along*dx+nx*sign,z=az+along*dz+nz*sign;
        return [x,ground(x,z)+.65,z];
      };
      const a=point(from,-1),b=point(from,1),c=point(to,-1),d=point(to,1);
      if (outline && ![a, b, c, d].every(([x, , z]) => containsPoint(outline, [x, z]))) continue;
      batch.triangle(a,b,c);batch.triangle(b,d,c);
    }
  }
}
