import { GeometryBatch, addBatch } from './geometry.js';
import { roadLift } from '../mapped/bridge-approach.js';
import { bikeLift } from './deck-clearance.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { assembleStreetDetails, sidewalkLift, streetCurb } from './street-details.js';
import { appendRoadEdges, roadIsFootpath } from './road-edges.js';

function detailedNear(boxes) {
  if (!boxes.length) return 18;
  return ([a, b, c]) => {
    const west = Math.min(a[0], b[0], c[0]), east = Math.max(a[0], b[0], c[0]);
    const north = Math.min(a[1], b[1], c[1]), south = Math.max(a[1], b[1], c[1]);
    return boxes.some(([left, top, right, bottom]) =>
      west < right && east > left && north < bottom && south > top) ? 2.5 : 18;
  };
}

const curbStep = 5;

// Closes the open side of a raised road. The top stays just below the surface so it is hidden at junctions.
function appendKerb(batch, shape, ground, paved) {
  for (const ring of [shape.ring, ...shape.holes]) {
    for (let index = 1; index < ring.length; index++) {
      const [ax, az] = ring[index - 1], [bx, bz] = ring[index];
      const count = Math.ceil(Math.hypot(bx - ax, bz - az) / curbStep);
      for (let step = 0; step < count; step++) {
        const [p, q] = [step / count, (step + 1) / count].map(t => [ax + (bx - ax) * t, az + (bz - az) * t]);
        const nx = (bz - az) / Math.hypot(bx - ax, bz - az), nz = (ax - bx) / Math.hypot(bx - ax, bz - az);
        if ([1, -1].every(side => paved((p[0] + q[0]) / 2 + nx * side * .8, (p[1] + q[1]) / 2 + nz * side * .8))) continue;
        const height = [p, q].map(([x, z]) => ground(x, z));
        const [a, b] = [p, q].map(([x, z], end) => [x, height[end] + roadLift - .03, z]);
        const [c, d] = [p, q].map(([x, z], end) => [x, height[end] - .25, z]);
        batch.triangle(a, c, b);
        batch.triangle(b, c, d);
      }
    }
  }
}

export function assembleRoads(group, { roads, bikePaths }, ground, mats, { approach, clearance, frontage, edgeTerrain, surfaces = [] } = {}) {
  const surfaceBoxes = surfaces.map(shape => {
    const xs = shape.ring.map(point => point[0]), zs = shape.ring.map(point => point[1]);
    return { shape, west: Math.min(...xs), east: Math.max(...xs), north: Math.min(...zs), south: Math.max(...zs) };
  });
  const paved = (x, z) => surfaceBoxes.some(({ shape, west, east, north, south }) =>
    x >= west && x <= east && z >= north && z <= south && containsPoint(shape, [x, z]));
  const streets=new GeometryBatch();
  const trails=new GeometryBatch();
  const bike=new GeometryBatch();
  const markings=new GeometryBatch();
  const edges = new GeometryBatch(), kerbs = new GeometryBatch();
  const arterial = new GeometryBatch(), sidewalks = new GeometryBatch(), curbs = new GeometryBatch();
  const pathsAt = clearance?.surface ?? ground;
  const pathSpacing = detailedNear([clearance?.box, frontage?.box].filter(Boolean));
  const streetSpacing = detailedNear(frontage ? [frontage.box] : []);
  for(const item of roads){
    if (item.role === 'carriageway') {
      arterial.floor(item, (x, z) => ground(x, z) + roadLift, 3);
      assembleStreetDetails(group, item, ground, mats);
      continue;
    }
    if (item.role === 'west_sidewalk' || item.role === 'east_sidewalk' || item.role === 'terminal_paving') {
      sidewalks.floor(item, (x, z) => ground(x, z) + sidewalkLift, 3);
      if (item.role === 'west_sidewalk' || item.role === 'east_sidewalk') streetCurb(curbs, item.ring, ground);
      continue;
    }
    const narrow = roadIsFootpath(item);
    const link = approach?.links.find(join => join.roadId === item.id);
    const outline = link ? { ...item, ring: link.roadRing } : item;
    appendKerb(kerbs, outline, narrow ? pathsAt : ground, paved);
    if (narrow) trails.floor(outline, (x, z) => pathsAt(x, z) + roadLift, pathSpacing);
    else {
      const start = streets.vertices.length;
      streets.floor(outline, (x, z) => ground(x, z) + roadLift, link ? 3 : streetSpacing);
      if (edgeTerrain?.touches(outline)) appendRoadEdges(edges, streets, start, outline, edgeTerrain.at);
    }
    if(item.widthM>=8)for(const line of item.centerlines??[]) streetMarks(markings,line,ground,link ? outline : undefined);
  }
  for (const item of bikePaths) bike.floor(item, (x, z) => pathsAt(x, z) + bikeLift, pathSpacing);
  addBatch(group,streets,mats.street);
  addBatch(group,trails,mats.trail);
  addBatch(group,bike,mats.bike);
  addBatch(group,markings,mats.paint);
  addBatch(group, arterial, mats.arterial ?? mats.street);
  addBatch(group, sidewalks, mats.sidewalk ?? mats.trail);
  addBatch(group, curbs, mats.curb ?? mats.street);
  const kerbMesh = addBatch(group, kerbs, mats.kerb ?? mats.trail);
  if (kerbMesh) kerbMesh.name = 'Road kerbs';
  const roadEdges = addBatch(group, edges, mats.bridge ?? mats.street);
  if (roadEdges) {
    roadEdges.name = 'Songjeong road edges';
  }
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
