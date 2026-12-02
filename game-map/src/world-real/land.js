import * as THREE from 'three';
import { GeometryBatch, addBatch } from './geometry.js';
import { groundSampler } from '../mapped/spatial.js';

function terrainMesh(grid, material) {
  const vertices=[], uv=[], indexes=[], colors=[];
  for(let row=0;row<grid.rows;row++){
    for(let col=0;col<grid.cols;col++){
      const index=row*grid.cols+col;
      const y=grid.heights[index],x=grid.origin[0]+col*grid.pitch,z=grid.origin[1]+row*grid.pitch;
      vertices.push(x,y,z);uv.push(x/21,z/21);
      const mix=THREE.MathUtils.clamp((y-4)/65,0,1);
      const tint=new THREE.Color('#b1a991').lerp(new THREE.Color('#809172'),mix);
      const variation=.94+(Math.sin(x*.033+z*.02)*Math.cos(z*.041-x*.01)+1)*.047;
      colors.push(tint.r*variation,tint.g*variation,tint.b*variation);
      if(col&&row){
        const north=index-grid.cols, west=index-1, northWest=north-1;
        indexes.push(northWest,west,north,north,west,index);
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(indexes);geo.computeVertexNormals();
  const terrain=new THREE.Mesh(geo,material);
  terrain.receiveShadow=true;
  return terrain;
}

export function assembleLand(group, data, mats) {
  const elevation=data.elevation, ground=groundSampler(elevation);
  group.add(terrainMesh(elevation,mats.terrain));
  const streets=new GeometryBatch();
  const trails=new GeometryBatch();
  const bike=new GeometryBatch();
  const markings=new GeometryBatch();
  for(const item of data.mobility.roads){
    const narrow=['cycleway','footway','steps','path','pedestrian'].includes(item.role);
    (narrow?trails:streets).floor(item,(x,z)=>ground(x,z)+.52,18);
    if(item.widthM>=8)for(const line of item.centerlines??[]) streetMarks(markings,line,ground);
  }
  for(const item of data.mobility.bikePaths)bike.floor(item,(x,z)=>ground(x,z)+.64,18);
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
