import { GeometryBatch, addBatch } from './geometry.js';
import { roadLift } from './bridge-approach.js';

export function assembleRoads(group, { roads, bikePaths }, ground, mats, approach) {
  const streets=new GeometryBatch();
  const trails=new GeometryBatch();
  const bike=new GeometryBatch();
  const markings=new GeometryBatch();
  for(const item of roads){
    const narrow=['cycleway','footway','steps','path','pedestrian'].includes(item.role);
    (narrow?trails:streets).floor(item,(x,z)=>ground(x,z)+roadLift,item.id === approach?.roadId ? 3 : 18);
    if(item.widthM>=8)for(const line of item.centerlines??[]) streetMarks(markings,line,ground);
  }
  for(const item of bikePaths)bike.floor(item,(x,z)=>ground(x,z)+.64,18);
  addBatch(group,streets,mats.street);
  addBatch(group,trails,mats.trail);
  addBatch(group,bike,mats.bike);
  addBatch(group,markings,mats.paint);
}

function streetMarks(batch,path,ground) {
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
      batch.triangle(a,b,c);batch.triangle(b,d,c);
    }
  }
}
