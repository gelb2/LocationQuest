import { drain } from './steps.js';
import * as THREE from 'three';
import { shoreline } from '../mapped/shoreline.js';
import { boxIndex } from '../mapped/area-index.js';
import { triangulate } from './geometry.js';

const farthest = 40, curtain = 8;

function distanceToSegment(x,z,a,b) {
  const dx=b[0]-a[0],dz=b[1]-a[1];
  const den=dx*dx+dz*dz;
  const v=den?THREE.MathUtils.clamp(((x-a[0])*dx+(z-a[1])*dz)/den,0,1):0;
  return Math.hypot(x-a[0]-dx*v,z-a[1]-dz*v);
}

/** Direction of the current: the mapped waterways point downstream, and the nearer one counts for more. */
export function currentAt(flows) {
  // A waterway 250 m away weighs less than a thousandth of one beside the point, so only the nearer ones are read.
  const near = boxIndex(flows.flatMap(line => line.slice(1).map((b, index) => {
    const a = line[index];
    return [Math.min(a[0], b[0]) - 250, Math.min(a[1], b[1]) - 250, Math.max(a[0], b[0]) + 250, Math.max(a[1], b[1]) + 250, { a, b }];
  })));
  return (x, z) => {
    let east = 0, south = 0;
    for (const [, , , , { a, b }] of near(x, z)) {
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!length) continue;
      const weight = Math.min(length, 60) / (distanceToSegment(x, z, a, b) ** 3 + 40) / length;
      east += (b[0] - a[0]) * weight;
      south += (b[1] - a[1]) * weight;
    }
    const total = Math.hypot(east, south) || 1;
    return [east / total, south / total];
  };
}

export const waterGeometry = (...args) => drain(waterGeometrySteps(...args));

/** The surface of `polygons` divided to `pitch`, one face of the outline a step. */
export function* waterGeometrySteps(polygons,pitch,bounds,level = () => 0,seamless = false) {
  const positions=[], bank=[], current=[], corners=new Map();
  const flowAt = currentAt(polygons.flatMap(polygon => polygon.flows ?? []));
  const edges = boxIndex(shoreline(polygons, bounds).map(({ a, b }) =>
    [Math.min(a[0], b[0]) - farthest, Math.min(a[1], b[1]) - farthest, Math.max(a[0], b[0]) + farthest, Math.max(a[1], b[1]) + farthest, a, b]));
  const shoreDistance = ([x, z]) => {
    let nearest = farthest;
    for (const [, , , , a, b] of edges(x, z)) nearest = Math.min(nearest, distanceToSegment(x,z,a,b));
    return nearest;
  };
  for(const polygon of polygons){
    const {points,faces}=triangulate(polygon);
    const top = (x, z) => {
      if (seamless) {
        const [west, north, east, south] = bounds;
        if (x === west || x === east) return THREE.MathUtils.lerp(level(x, north, polygon), level(x, south, polygon), (z - north) / (south - north));
        if (z === north || z === south) return THREE.MathUtils.lerp(level(west, z, polygon), level(east, z, polygon), (x - west) / (east - west));
      }
      return level(x, z, polygon);
    };
    function subdivide(a,b,c,depth){
      const options=[[a,b,c],[b,c,a],[c,a,b]].map(([p,q,r])=>({p,q,r,d:Math.hypot(p[0]-q[0],p[1]-q[1])}));
      const {p,q,r,d}=options.reduce((max,next)=>next.d>max.d?next:max);
      if(d>pitch&&depth<13){
        const center=[(p[0]+q[0])/2,(p[1]+q[1])/2,(p[2]+q[2])/2];
        subdivide(p,center,r,depth+1);subdivide(center,q,r,depth+1);
        return;
      }
      const clockwise=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])>0;
      for(const point of (clockwise?[a,c,b]:[a,b,c])){
        // Neighbouring triangles share their corners, so each corner is measured once.
        const key = point[0] + ',' + point[1];
        if (!corners.has(key)) corners.set(key, [seamless ? point[2] : level(point[0], point[1], polygon), shoreDistance(point), ...flowAt(...point)]);
        const [y, shore, east, south] = corners.get(key);
        positions.push(point[0],-point[1],y);bank.push(shore);current.push(east, south);
      }
    }
    for(const face of faces){yield;subdivide(...face.map(i=>[points[i].x,points[i].y,top(points[i].x,points[i].y)]),0);}
    // Where the tile's edge cuts the water, a curtain of it hangs down, so the far ground past an edge not built yet
    // shows no gap under the water's edge.
    if (bounds && !seamless) for (const ring of [polygon.ring, ...polygon.holes]) for (let i = 1; i < ring.length; i++) {
      const a = ring[i - 1], b = ring[i];
      if (!bounds.some((edge, index) => Math.abs(a[index % 2] - edge) < .05 && Math.abs(b[index % 2] - edge) < .05)) continue;
      const [ya, yb] = [a, b].map(point => level(point[0], point[1], polygon)), flow = flowAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      const top = [[a, ya], [b, yb]], foot = [[a, ya - curtain], [b, yb - curtain]];
      for (const [[p, py], [q, qy], [r, ry]] of [[top[0], foot[0], top[1]], [top[1], foot[0], foot[1]], [top[0], top[1], foot[0]], [top[1], foot[1], foot[0]]]) {
        positions.push(p[0], -p[1], py, q[0], -q[1], qy, r[0], -r[1], ry);
        bank.push(farthest, farthest, farthest);
        current.push(...flow, ...flow, ...flow);
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('bankDistance',new THREE.Float32BufferAttribute(bank,1));
  geo.setAttribute('current',new THREE.Float32BufferAttribute(current,2));
  geo.computeBoundingSphere();
  return geo;
}
