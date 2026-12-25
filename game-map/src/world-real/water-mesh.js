import { drain } from './steps.js';
import * as THREE from 'three';
import { shoreline } from '../mapped/shoreline.js';
import { boxIndex } from '../mapped/area-index.js';
import { triangulate } from './geometry.js';

// Past `farthest` from every bank the river of a tile is divided no finer than `open`.
const farthest = 40, curtain = 8, open = 32;

// 물 면의 꼭짓점과 모서리 표. 조각마다 다시 쓴다. 꼭짓점마다 배열과 글자 열쇠를 만들면 버린 메모리가 1초에 4MB씩 쌓인다.
const spares = [], bits = new Float64Array(2), words = new Uint32Array(bits.buffer);
const wider = (array, length) => { const more = new array.constructor(length); more.set(array); return more; };
class Sheet {
  positions = new Float32Array(98304);
  bank = new Float32Array(32768);
  current = new Float32Array(65536);
  at = new Float64Array(32768);
  values = new Float32Array(65536);
  table = new Uint32Array(32768);

  reset() { this.count = this.corners = 0; this.table.fill(0); }

  /** 이웃한 삼각형이 함께 쓰는 모서리의 번호. 처음 보는 자리면 새 번호를 주고 `fresh` 를 켠다. */
  corner(x, z) {
    if (this.corners * 2 >= this.table.length) this.#grow();
    const mask = this.table.length - 1;
    let slot = this.#slot(x, z, mask);
    for (; this.table[slot]; slot = slot + 1 & mask) {
      const i = this.table[slot] - 1;
      if (this.at[i * 2] === x && this.at[i * 2 + 1] === z) { this.fresh = false; return i; }
    }
    this.at[this.corners * 2] = x;
    this.at[this.corners * 2 + 1] = z;
    this.table[slot] = ++this.corners;
    this.fresh = true;
    return this.corners - 1;
  }

  #slot(x, z, mask) {
    bits[0] = x + 0;
    bits[1] = z + 0;
    const mixed = Math.imul(words[0] ^ Math.imul(words[1], 0x9e3779b1), 0x85ebca6b) ^ Math.imul(words[2] ^ Math.imul(words[3], 0xc2b2ae35), 0x27d4eb2f);
    return (mixed ^ mixed >>> 15) & mask;
  }

  #grow() {
    this.at = wider(this.at, this.at.length * 2);
    this.values = wider(this.values, this.values.length * 2);
    this.table = new Uint32Array(this.table.length * 2);
    const mask = this.table.length - 1;
    for (let i = 0; i < this.corners; i++) {
      let slot = this.#slot(this.at[i * 2], this.at[i * 2 + 1], mask);
      while (this.table[slot]) slot = slot + 1 & mask;
      this.table[slot] = i + 1;
    }
  }

  push(x, y, z, bank, east, south) {
    const i = this.count++;
    if (i === this.bank.length) {
      this.positions = wider(this.positions, i * 6);
      this.bank = wider(this.bank, i * 2);
      this.current = wider(this.current, i * 4);
    }
    this.positions[i * 3] = x; this.positions[i * 3 + 1] = y; this.positions[i * 3 + 2] = z;
    this.bank[i] = bank;
    this.current[i * 2] = east; this.current[i * 2 + 1] = south;
  }
}

function distanceToSegment(x,z,a,b) {
  const dx=b[0]-a[0],dz=b[1]-a[1];
  const den=dx*dx+dz*dz;
  const v=den?THREE.MathUtils.clamp(((x-a[0])*dx+(z-a[1])*dz)/den,0,1):0;
  return Math.hypot(x-a[0]-dx*v,z-a[1]-dz*v);
}

/** Direction of the current: the mapped waterways point downstream, and the nearer one counts for more. */
export function currentAt(flows, fallback = [0, 0]) {
  // A waterway 250 m away weighs less than a thousandth of one beside the point, so only the nearer ones are read, and there they fade to nothing.
  // Where they have nearly faded the `fallback` takes over by degrees: a sudden turn would show as a line across the water.
  const faint = 1e-5;
  const near = boxIndex(flows.flatMap(line => line.slice(1).map((b, index) => {
    const a = line[index];
    return [Math.min(a[0], b[0]) - 250, Math.min(a[1], b[1]) - 250, Math.max(a[0], b[0]) + 250, Math.max(a[1], b[1]) + 250, { a, b }];
  })));
  return (x, z) => {
    let east = 0, south = 0;
    for (const [, , , , { a, b }] of near(x, z)) {
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!length) continue;
      const weight = Math.min(length, 60) * Math.max(0, 1 / (distanceToSegment(x, z, a, b) ** 3 + 40) - 1 / (250 ** 3 + 40)) / length;
      east += (b[0] - a[0]) * weight;
      south += (b[1] - a[1]) * weight;
    }
    if (!east && !south) return fallback;
    const short = Math.max(0, faint - Math.hypot(east, south));
    east += fallback[0] * short;
    south += fallback[1] * short;
    const total = Math.hypot(east, south) || 1;
    return [east / total, south / total];
  };
}

export const waterGeometry = (...args) => drain(waterGeometrySteps(...args));

/** The surface of `polygons` divided to `pitch`, one face of the outline a step. `beside` holds the banks and waterways of the
 * tiles around, within reach of this one, so both sides of a tile's edge reckon the same distance to the bank and the same current. */
export function* waterGeometrySteps(polygons,pitch,bounds,level = () => 0,seamless = false,fallback,beside) {
  const sheet = spares.pop() ?? new Sheet();
  sheet.reset();
  const flowAt = currentAt([...polygons.flatMap(polygon => polygon.flows ?? []), ...(beside?.flows ?? [])], fallback);
  const edges = boxIndex([...shoreline(polygons, bounds), ...(beside?.banks ?? []).flatMap(line => line.slice(1).map((b, index) => ({ a: line[index], b })))].map(({ a, b }) =>
    [Math.min(a[0], b[0]) - farthest, Math.min(a[1], b[1]) - farthest, Math.max(a[0], b[0]) + farthest, Math.max(a[1], b[1]) + farthest, a, b]));
  const shoreDistance = (x, z) => {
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
    // Neighbouring triangles share their corners, so each corner is measured once.
    function measure(x, z, height) {
      const i = sheet.corner(x, z), { values } = sheet;
      if (sheet.fresh) {
        const flow = flowAt(x, z);
        values[i * 4] = seamless ? height : level(x, z, polygon);
        values[i * 4 + 1] = shoreDistance(x, z);
        values[i * 4 + 2] = flow[0];
        values[i * 4 + 3] = flow[1];
      }
      return i;
    }
    function add(x, z, height) {
      const i = measure(x, z, height), { values } = sheet;
      sheet.push(x, -z, values[i * 4], values[i * 4 + 1], values[i * 4 + 2], values[i * 4 + 3]);
    }
    const far = (x, z, height) => sheet.values[measure(x, z, height) * 4 + 1] >= farthest;
    /** The length of the edge if it still has to be halved, or 0. It reads nothing but the edge, so both triangles on it agree. */
    function halve(ax, az, ah, bx, bz, bh) {
      const length = Math.hypot(ax - bx, az - bz);
      if (length <= pitch) return 0;
      // A tile's river lies flat within a face, so open water needs fewer corners and keeps its shape.
      if (seamless && length <= open && far(ax, az, ah) && far(bx, bz, bh) && far((ax + bx) / 2, (az + bz) / 2, (ah + bh) / 2)) return 0;
      return length;
    }
    function subdivide(ax, az, ah, bx, bz, bh, cx, cz, ch, depth) {
      const ab = halve(ax, az, ah, bx, bz, bh), bc = halve(bx, bz, bh, cx, cz, ch), ca = halve(cx, cz, ch, ax, az, ah);
      const longest = bc > ab ? ca > bc ? 2 : 1 : ca > ab ? 2 : 0;
      if ((ab || bc || ca) && depth < 13) {
        if (longest === 0) split(ax, az, ah, bx, bz, bh, cx, cz, ch, depth + 1);
        else if (longest === 1) split(bx, bz, bh, cx, cz, ch, ax, az, ah, depth + 1);
        else split(cx, cz, ch, ax, az, ah, bx, bz, bh, depth + 1);
        return;
      }
      const clockwise = (bx - ax) * (cz - az) - (bz - az) * (cx - ax) > 0;
      add(ax, az, ah);
      if (clockwise) { add(cx, cz, ch); add(bx, bz, bh); }
      else { add(bx, bz, bh); add(cx, cz, ch); }
    }
    /** 변 p-q 의 가운데에서 둘로 나눈다. */
    function split(px, pz, ph, qx, qz, qh, rx, rz, rh, depth) {
      const x = (px + qx) / 2, z = (pz + qz) / 2, h = (ph + qh) / 2;
      subdivide(px, pz, ph, x, z, h, rx, rz, rh, depth);
      subdivide(x, z, h, qx, qz, qh, rx, rz, rh, depth);
    }
    for (const [i, j, k] of faces) {
      yield;
      const a = points[i], b = points[j], c = points[k];
      subdivide(a.x, a.y, top(a.x, a.y), b.x, b.y, top(b.x, b.y), c.x, c.y, top(c.x, c.y), 0);
    }
    // Where the tile's edge cuts the water, a curtain of it hangs down, so the far ground past an edge not built yet
    // shows no gap under the water's edge.
    if (bounds && !seamless) for (const ring of [polygon.ring, ...polygon.holes]) for (let i = 1; i < ring.length; i++) {
      const a = ring[i - 1], b = ring[i];
      if (!bounds.some((edge, index) => Math.abs(a[index % 2] - edge) < .05 && Math.abs(b[index % 2] - edge) < .05)) continue;
      const [ya, yb] = [a, b].map(point => level(point[0], point[1], polygon)), flow = flowAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      const top = [[a, ya], [b, yb]], foot = [[a, ya - curtain], [b, yb - curtain]];
      for (const [[p, py], [q, qy], [r, ry]] of [[top[0], foot[0], top[1]], [top[1], foot[0], foot[1]], [top[0], top[1], foot[0]], [top[1], foot[1], foot[0]]]) {
        sheet.push(p[0], -p[1], py, farthest, flow[0], flow[1]);
        sheet.push(q[0], -q[1], qy, farthest, flow[0], flow[1]);
        sheet.push(r[0], -r[1], ry, farthest, flow[0], flow[1]);
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(sheet.positions.slice(0, sheet.count * 3),3));
  geo.setAttribute('bankDistance',new THREE.BufferAttribute(sheet.bank.slice(0, sheet.count),1));
  geo.setAttribute('current',new THREE.BufferAttribute(sheet.current.slice(0, sheet.count * 2),2));
  geo.computeBoundingSphere();
  spares.push(sheet);
  return geo;
}
