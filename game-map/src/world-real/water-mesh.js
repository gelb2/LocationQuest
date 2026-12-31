import { drain } from './steps.js';
import * as THREE from 'three';
import { shoreline } from '../mapped/shoreline.js';
import { boxIndex } from '../mapped/area-index.js';
import { triangulate } from './geometry.js';

// Past `farthest` from every bank the river of a tile is divided no finer than `open`.
const farthest = 40, curtain = 8, open = 32, sunk = .3;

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
  // 24m 칸으로 나누면 물길 한 토막이 칸 수백 개에 든다. 네 칸씩 묶어 담고 읽을 때 칸을 가린다.
  // A waterway 250 m away weighs less than a thousandth of one beside the point, so only the nearer ones are read, and there they fade to nothing.
  // Where they have nearly faded the `fallback` takes over by degrees: a sudden turn would show as a line across the water.
  const faint = 1e-5, last = 1 / (250 ** 3 + 40);
  const near = boxIndex(flows.flatMap(line => line.slice(1).map((b, index) => {
    const a = line[index];
    return [Math.min(a[0], b[0]) - 250, Math.min(a[1], b[1]) - 250, Math.max(a[0], b[0]) + 250, Math.max(a[1], b[1]) + 250].map(value => Math.floor(value / 24)).concat({ a, b });
  })), 4);
  return (x, z) => {
    const col = Math.floor(x / 24), row = Math.floor(z / 24);
    let east = 0, south = 0;
    for (const [c0, r0, c1, r1, { a, b }] of near(col, row)) {
      if (col < c0 || col > c1 || row < r0 || row > r1) continue;
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!length) continue;
      const weight = Math.min(length, 60) * Math.max(0, 1 / (distanceToSegment(x, z, a, b) ** 3 + 40) - last) / length;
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

/** The surface of `polygons` divided to `pitch`, one face of the outline a step.
 * `level` 이 도시 전체에서 이어지는 강(`joined`)만 조각 가장자리의 높이를 변을 `joined` 토막으로 나눈 점들을 이은 선에 맞춘다.
 * 섞은 수면(`tileFrame.level`)은 변의 가운데에서 꺾이므로 두 토막이다. 양 끝만 이으면 강이 지나지 않는 모서리의 높이가 섞여 강이 땅 위로 뜬다.
 * 개울과 제 물가 높이에 놓인 물은 모서리가 언덕일 때 그 선을 따라 하늘로 끌려 올라가므로 제 높이를 쓰고, 이웃과의 틈은 커튼으로 가린다.
 * `falls` 는 더 낮은 물과 맞닿은 변(`waterFallSteps`)이고, 낮은 수면 밑까지 커튼을 내린다.
 * `beside` 는 이웃 조각의 가까운 물가와 물길 선이다. 조각 변의 양쪽이 물가까지의 거리와 흐름을 같게 셈한다. */
export function* waterGeometrySteps(polygons,pitch,bounds,level = () => 0,seamless = false,fallback,joined = seamless,falls = [],beside) {
  const sheet = spares.pop() ?? new Sheet(), stack = new Float64Array(160);
  let pending = 0;
  sheet.reset();
  const flowAt = currentAt([...polygons.flatMap(polygon => polygon.flows ?? []), ...(beside?.flows ?? [])], fallback);
  yield;
  const edges = boxIndex([...shoreline(polygons, bounds), ...(beside?.banks ?? []).flatMap(line => line.slice(1).map((b, index) => ({ a: line[index], b })))].map(({ a, b }) =>
    [Math.min(a[0], b[0]) - farthest, Math.min(a[1], b[1]) - farthest, Math.max(a[0], b[0]) + farthest, Math.max(a[1], b[1]) + farthest, a, b]));
  const shoreDistance = (x, z) => {
    let nearest = farthest;
    for (const [, , , , a, b] of edges(x, z)) nearest = Math.min(nearest, distanceToSegment(x,z,a,b));
    return nearest;
  };
  /** A sheet of the water hangs along a-b from the heights `top` to `foot`, seen from both sides. */
  function hang(a, b, top, foot) {
    const flow = flowAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), [p, q, r, s] = [[a, top[0]], [b, top[1]], [a, foot[0]], [b, foot[1]]];
    for (const [point, y] of [p, r, q, q, r, s, p, q, r, q, s, r]) sheet.push(point[0], -point[1], y, farthest, flow[0], flow[1]);
  }
  /** 긴 변을 `pitch` 이하로 나눈 토막. 제 수면을 따라 굽는 물의 커튼이 면의 끝과 맞는다. 이어지는 강은 면이 곧아 나누지 않는다. */
  function pieces(a, b) {
    const count = joined ? 1 : Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / pitch)), at = k => [a[0] + (b[0] - a[0]) * k / count, a[1] + (b[1] - a[1]) * k / count];
    return Array.from({ length: count }, (_, k) => [at(k), at(k + 1)]);
  }
  for(const polygon of polygons){
    const {points,faces}=triangulate(polygon);
    const top = (x, z) => {
      if (joined) {
        const [west, north, east, south] = bounds;
        const along = (from, to, at, read) => {
          const step = (to - from) / joined, start = from + step * Math.min(joined - 1, Math.floor((at - from) / step));
          return THREE.MathUtils.lerp(read(start), read(start + step), (at - start) / step);
        };
        if (x === west || x === east) return along(north, south, z, v => level(x, v, polygon));
        if (z === north || z === south) return along(west, east, x, v => level(v, z, polygon));
      }
      return level(x, z, polygon);
    };
    // Neighbouring triangles share their corners, so each corner is measured once.
    function measure(x, z, height) {
      const i = sheet.corner(x, z), { values } = sheet;
      if (sheet.fresh) {
        const flow = flowAt(x, z);
        // 조각을 건너 이어지는 강(`joined`)만 모서리 높이를 잇는다. 개울과 넓은 물은 꼭짓점마다 제 수면을 잰다.
        // 잇기만 하면 골짜기를 건너는 큰 삼각형이 땅 위로 53m까지 떴다.
        values[i * 4] = joined ? height : level(x, z, polygon);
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
    /** 쌓아 둔 삼각형을 `most` 개까지 나눈다. 나눈 둘 가운데 뒤의 것을 먼저 쌓아 되부르던 차례 그대로 내려간다. 강 한가운데의 큰 면 하나가 16ms라 면 안에서도 쉰다. */
    function subdivide(most) {
      for (; pending && most; most--) {
        const at = --pending * 10;
        divide(stack[at], stack[at + 1], stack[at + 2], stack[at + 3], stack[at + 4], stack[at + 5], stack[at + 6], stack[at + 7], stack[at + 8], stack[at + 9]);
      }
      return pending;
    }
    function push(ax, az, ah, bx, bz, bh, cx, cz, ch, depth) {
      const at = pending++ * 10;
      stack[at] = ax; stack[at + 1] = az; stack[at + 2] = ah; stack[at + 3] = bx; stack[at + 4] = bz; stack[at + 5] = bh; stack[at + 6] = cx; stack[at + 7] = cz; stack[at + 8] = ch; stack[at + 9] = depth;
    }
    function divide(ax, az, ah, bx, bz, bh, cx, cz, ch, depth) {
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
      push(x, z, h, qx, qz, qh, rx, rz, rh, depth);
      push(px, pz, ph, x, z, h, rx, rz, rh, depth);
    }
    for (const [i, j, k] of faces) {
      yield;
      const a = points[i], b = points[j], c = points[k];
      push(a.x, a.y, top(a.x, a.y), b.x, b.y, top(b.x, b.y), c.x, c.y, top(c.x, c.y), 0);
      while (subdivide(250)) yield;
    }
    // Where the tile's edge cuts the water, a curtain of it hangs down, so the far ground past an edge not built yet
    // shows no gap under the water's edge.
    // 이어지는 강도 커튼을 내린다. 이웃 조각이 같은 물을 넓은 물로 낮게 놓으면 변에 틈이 남는다.
    if (bounds) for (const ring of [polygon.ring, ...polygon.holes]) for (let i = 1; i < ring.length; i++) {
      const a = ring[i - 1], b = ring[i];
      if (!bounds.some((edge, index) => Math.abs(a[index % 2] - edge) < .05 && Math.abs(b[index % 2] - edge) < .05)) continue;
      for (const [p, q] of pieces(a, b)) {
        const [ya, yb] = [p, q].map(point => top(point[0], point[1]));
        hang(p, q, [ya, yb], [ya - curtain, yb - curtain]);
      }
    }
  }
  // Where this water ends above a lower one, its edge is closed down to below that surface.
  for (const { item, a, b, low } of falls) {
    const parts = pieces(a, b);
    parts.forEach(([p, q], k) => hang(p, q, [p, q].map(([x, z]) => level(x, z, item)), [k, k + 1].map(end => low[0] + (low[1] - low[0]) * end / parts.length - sunk)));
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(sheet.positions.slice(0, sheet.count * 3),3));
  geo.setAttribute('bankDistance',new THREE.BufferAttribute(sheet.bank.slice(0, sheet.count),1));
  geo.setAttribute('current',new THREE.BufferAttribute(sheet.current.slice(0, sheet.count * 2),2));
  geo.computeBoundingSphere();
  spares.push(sheet);
  return geo;
}
