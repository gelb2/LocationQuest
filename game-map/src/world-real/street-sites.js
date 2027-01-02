// 정본: [계단·사면·터널 입구·공사장](../../../design/GRAPHICS-RENDERING-CANON.md#계단사면터널-입구공사장)
// Building sites and empty lots: the outline and the state come from the record (street.records, role `site`), what stands inside is drawn from the state and the size.
import * as THREE from 'three';
import { recordsOf } from '../mapped/street-records-of.js';
import { areaIndex } from '../mapped/area-index.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { hashId } from '../mapped/spatial.js';
import { drawRules } from '../shared/draw-rules.js';
import { box as solidBox } from './detail-range/boxes.js';
import { cellPartSteps, matchSteps, solidSteps } from './detail-range/solids.js';
import { PaintedBatch, addBatch } from './geometry.js';
import { Parts, partsMaterial } from './parts.js';
import { compactParts } from './small-attributes.js';
import { plainLand } from './plain-land.js';
import { areaOf, boxAround } from './street-records.js';

// The photographed earth under these colours keeps about a quarter of the light: the colour named here is that of the finished surface.
const yellowed = new THREE.Color(.96, .94, 1.3);
export const onEarth = (hex, strength = 1) => new THREE.Color(hex).multiplyScalar(2.4 * strength).multiply(yellowed);
const steel = { rough: .5, metal: .5 }, hoarding = ['#e9ebe8', '#dfe5e6', '#8fa9b5', '#6f8f84'], craneYellow = '#d99a1e';
// A tower crane stands on a site this large or more. Smaller ones are built with a truck crane that comes and goes.
export const craneSite = 900;
const cellSize = drawRules().reach.cell;

/** Whether the record says that something is being built, rather than that the lot is bare. */
export const underWork = row => /공사|착공|신축|construct|build/i.test(row.attrs?.state ?? '');

/** A steel fence of folded sheets 3 m high with posts behind it, and a wide gate on the side of the street. */
function* fenceSteps(parts, ring, ground, street, seed) {
  const tone = hoarding[seed % hoarding.length], sides = [];
  for (let index = 1; index < ring.length; index++) {
    const [a, b] = [ring[index - 1], ring[index]], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (length < .4) continue;
    const middle = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], across = [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
    const atStreet = [2, 5, 8].some(far => [-1, 1].some(way => street(middle[0] + across[0] * far * way, middle[1] + across[1] * far * way)));
    // 조각의 가장자리에서 잘린 변에는 담이 없다.
    if ([0, 1].some(k => Math.abs(a[k]) > 479.9 && Math.abs(a[k] - b[k]) < .1)) continue;
    sides.push({ a, b, length, atStreet });
  }
  let stood = 0;
  const gateSide = sides.filter(side => side.length > 7).sort((p, q) => q.atStreet - p.atStreet || q.length - p.length)[0];
  for (const side of sides) {
    const { a, b, length } = side, dir = [(b[0] - a[0]) / length, (b[1] - a[1]) / length], across = [-dir[1], dir[0]];
    const gate = side === gateSide ? [length / 2 - 3, length / 2 + 3] : undefined, bays = [];
    for (const [from, to] of gate ? [[0, gate[0]], [gate[1], length]] : [[0, length]]) {
      const count = Math.max(1, Math.round((to - from) / 2.4));
      for (let bay = 0; bay < count; bay++) bays.push([from + (to - from) * bay / count, from + (to - from) * (bay + 1) / count]);
    }
    const at = (far, y, out = 0) => [a[0] + dir[0] * far + across[0] * out, y, a[1] + dir[1] * far + across[1] * out];
    for (const [from, to] of bays) {
      if (++stood % 16 === 0) yield;
      const foot = [from, to].map(far => { const [x, , z] = at(far, 0); return ground(x, z) - .05; }), head = Math.max(...foot) + 3, folds = Math.max(2, Math.round((to - from) / .3));
      const positions = [];
      for (let fold = 0; fold < folds; fold++) {
        const line = [fold / folds, (fold + .5) / folds, (fold + 1) / folds].map((part, index) => [from + (to - from) * part, index === 1 ? .035 : -.035, foot[0] + (foot[1] - foot[0]) * part]);
        for (const [p, q] of [[line[0], line[1]], [line[1], line[2]]]) positions.push(...at(p[0], p[2], p[1]), ...at(q[0], q[2], q[1]), ...at(q[0], head, q[1]), ...at(p[0], p[2], p[1]), ...at(q[0], head, q[1]), ...at(p[0], head, p[1]));
      }
      parts.flat(positions, tone, { rough: .55, metal: .25 });
      parts.bar(at(from, foot[0]), at(from, head + .05), .04, '#7d8688', { sides: 5, ...steel });
      parts.bar(at(from, head), at(to, head), .045, '#7d8688', { sides: 4, ...steel });
      parts.bar(at(from, (foot[0] + head) / 2, .06), at(to, (foot[1] + head) / 2, .06), .03, '#7d8688', { sides: 4, ...steel });
    }
    if (!gate) continue;
    // Two leaves of framed mesh between taller posts, under a beam.
    const [x, , z] = at(length / 2, 0), floor = ground(x, z), head = floor + 4.4;
    for (const far of gate) parts.bar(at(far, floor - .2), at(far, head), .11, '#3f6f9a', { sides: 8, ...steel });
    parts.bar(at(gate[0], head), at(gate[1], head), .1, '#3f6f9a', { sides: 6, ...steel });
    for (const [from, to] of [[gate[0] + .15, length / 2 - .05], [length / 2 + .05, gate[1] - .15]]) {
      for (const y of [.15, 1.2, 2.3, 3.4]) parts.bar(at(from, floor + y), at(to, floor + y), .035, '#3f6f9a', { sides: 4, ...steel });
      for (let bar = 0; bar <= 9; bar++) parts.bar(at(from + (to - from) * bar / 9, floor + .15), at(from + (to - from) * bar / 9, floor + 3.4), bar % 9 ? .014 : .045, '#3f6f9a', { sides: 4, ...steel });
    }
  }
}

/** A tower crane: lattice mast, jib with its trolley and hook, counter jib with its weights, and the cab. */
function towerCrane(parts, [x, z], floor, { high, jib, turn }) {
  const bar = (a, b, radius, hex = craneYellow) => parts.bar(a, b, radius, hex, { sides: 4, rough: .55, metal: .35 }), half = .85, bay = 2.4, bays = Math.round(high / bay), top = floor + bays * bay;
  const corner = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [x + u * half, z + v * half]);
  parts.box([4.6, 1.1, 4.6], [x, floor + .35, z], '#9d9a90', { rough: .95 });
  for (const [cx, cz] of corner) bar([cx, floor + .8, cz], [cx, top, cz], .09);
  for (let level = 0; level < bays; level++) corner.forEach((p, index) => {
    const q = corner[(index + 1) % 4], y = floor + level * bay + .8;
    if (y + bay > top) return;
    bar([p[0], y + bay, p[1]], [q[0], y + bay, q[1]], .045);
    bar(level % 2 ? [p[0], y, p[1]] : [q[0], y, q[1]], level % 2 ? [q[0], y + bay, q[1]] : [p[0], y + bay, p[1]], .045);
  });
  const dir = [Math.cos(turn), Math.sin(turn)], side = [-dir[1], dir[0]], at = (far, y, across = 0) => [x + dir[0] * far + side[0] * across, top + y, z + dir[1] * far + side[1] * across];
  parts.add(new THREE.CylinderGeometry(1.15, 1.15, .7, 14), [x, top + .35, z], '#5d6265', steel);
  // The head, from which the ties hold both arms.
  for (const across of [-.7, .7]) for (const far of [-.7, .7]) bar(at(far, .7, across), at(0, 7.4), .08);
  for (const [reach, from] of [[jib, 1], [-jib * .3, -1]]) {
    const steps = Math.round(Math.abs(reach) / 2.2), point = (step, kind) => { const far = from + (reach - from) * step / steps; return kind === 2 ? at(far, 2.1) : at(far, 1, kind ? .6 : -.6); };
    for (const kind of [0, 1, 2]) if (reach > 0 || kind < 2) bar(point(0, kind), point(steps, kind), .06);
    for (let step = 0; step < steps; step++) {
      bar(point(step, 0), point(step, 1), .03);
      if (reach < 0) { bar(point(step, 0), point(step + 1, 1), .03); continue; }
      for (const kind of [0, 1]) { bar(point(step, kind), point(step + .5, 2), .03); bar(point(step + .5, 2), point(step + 1, kind), .03); }
    }
    for (const part of reach > 0 ? [.45, .85] : [.85]) bar(at(0, 7.4), at(reach * part, reach > 0 ? 2.1 : 1.1), .035, '#3e4346');
  }
  for (let weight = 0; weight < 4; weight++) parts.box([.5, 2.1, 1.3], at(-jib * .3 + .5 + weight * .62, .1), '#a3a097', { turn: [0, -turn, 0], rough: .95 });
  parts.box([1.7, 2, 1.4], at(1.7, -.35, 1.35), '#e6e4da', { turn: [0, -turn, 0], rough: .5 });
  parts.box([1.2, 1, 1.45], at(2, -.1, 1.36), '#2c3a42', { turn: [0, -turn, 0], rough: .15 });
  const hang = at(jib * .62, .6);
  parts.box([1.3, .35, 1.1], hang, '#4b5154', { turn: [0, -turn, 0], ...steel });
  const hook = high * .55;
  for (const across of [-.2, .2]) bar(at(jib * .62, .5, across), at(jib * .62, .5 - hook, across), .018, '#26292b');
  parts.box([.45, .7, .35], at(jib * .62, .2 - hook), '#c9452f', { turn: [0, -turn, 0], ...steel });
}

const piles = {
  bars(parts, at, turn) {
    for (const row of [0, 1, 2]) for (let bar = 0; bar < 7 - row; bar++) parts.bar(at(-4, .2 + row * .13, (bar - (6 - row) / 2) * .15), at(4, .2 + row * .13, (bar - (6 - row) / 2) * .15), .05, '#7d4a30', { sides: 5, rough: .85, metal: .3 });
    for (const far of [-2.6, 0, 2.6]) parts.box([.16, .16, 1.5], at(far, .06), '#8a6a45', { turn: [0, -turn, 0], rough: .95 });
  },
  boards(parts, at, turn) {
    for (let layer = 0; layer < 9; layer++) parts.box([2.4, .09, 1.2], at((layer * 7 % 5 - 2) * .02, .18 + layer * .11, (layer * 3 % 5 - 2) * .02), layer % 3 ? '#b98b52' : '#a07440', { turn: [0, -turn + (layer % 4 - 1.5) * .012, 0], rough: .9 });
    for (const far of [-.9, .9]) parts.box([.12, .12, 1.2], at(far, .06), '#7c5a38', { turn: [0, -turn, 0], rough: .95 });
  },
  beams(parts, at, turn) {
    for (let beam = 0; beam < 5; beam++) {
      const y = .12 + Math.floor(beam / 3) * .34, across = (beam % 3 - 1) * .42 + Math.floor(beam / 3) * .2;
      for (const [high, up] of [[.02, 0], [.02, .28]]) parts.box([6.4, high, .3], at(0, y + up, across), '#8b4a34', { turn: [0, -turn, 0], rough: .8, metal: .3 });
      parts.box([6.4, .28, .02], at(0, y + .14, across), '#8b4a34', { turn: [0, -turn, 0], rough: .8, metal: .3 });
    }
  },
  office(parts, at, turn) {
    const box = (size, far, y, across, hex, finish) => parts.box(size, at(far, y, across), hex, { turn: [0, -turn, 0], ...finish });
    for (const floor of [0, 1]) {
      const y = floor * 2.65;
      box([6, 2.5, 2.4], 0, y + 1.35, 0, '#dfe2df', { rough: .6, metal: .15 });
      box([6.1, .14, 2.5], 0, y + 2.6, 0, '#4d6f86', { rough: .5 });
      for (const far of [-1.6, .2]) { box([1.2, 1, .06], far, y + 1.6, 1.2, '#2b3a42', { rough: .15 }); box([1.34, .06, .12], far, y + 1.07, 1.22, '#c5c9c7', steel); }
      box([.85, 2, .06], 2.1, y + 1.15, 1.2, '#4d6f86', { rough: .5 });
    }
    for (let tread = 0; tread < 10; tread++) box([.8, .05, .28], -3.4 - .0, .28 + tread * .27, 1.2 - tread * .26, '#7d8688', steel);
  },
};

/** A heap of dug earth: an uneven cone. */
function heap(batch, ground, [x, z], radius, seed, tones = ['#8c8074', '#978a7d', '#80746a'].map(hex => onEarth(hex))) {
  const sides = 18, rows = 5, ring = row => Array.from({ length: sides }, (_, side) => {
    const turn = side / sides * Math.PI * 2, rough = 1 + Math.sin(turn * 3 + seed) * .12 + Math.sin(turn * 5 + seed * 2) * .07, part = row / rows, away = radius * part * rough;
    const px = x + Math.cos(turn) * away, pz = z + Math.sin(turn) * away * .8;
    return [px, ground(px, pz) - .05 + radius * .52 * (1 - part) ** 1.25 * (1 + Math.sin(turn * 4 + row) * .05), pz];
  });
  for (let row = 1; row <= rows; row++) {
    const [inner, outer] = [ring(row - 1), ring(row)], tone = batch.in(tones[row % 3]);
    for (let side = 0; side < sides; side++) { const next = (side + 1) % sides; tone.triangle(inner[side], outer[next], outer[side]); if (row > 1) tone.triangle(inner[side], inner[next], outer[next]); }
  }
}

/** Weeds on an empty lot: tufts of five blades. */
function weeds(batch, ground, ring, area, seed) {
  const box = boxAround(ring), count = Math.min(900, Math.round(area * .8)), tones = ['#6d7f3c', '#82904a', '#97955a', '#5c7034'].map(hex => batch.in(onEarth(hex, 3.2)));
  for (let index = 0; index < count; index++) {
    const spot = hashId(seed + ':' + index), [u, v] = [(spot % 997) / 997 - .5, ((spot >>> 11) % 991) / 991 - .5];
    const x = box.middle[0] + box.axes[0][0] * box.size[0] * u + box.axes[1][0] * box.size[1] * v, z = box.middle[1] + box.axes[0][1] * box.size[0] * u + box.axes[1][1] * box.size[1] * v;
    if (!containsPoint({ ring, holes: [] }, [x, z])) continue;
    const y = ground(x, z), high = .25 + (spot >>> 5) % 60 / 100;
    for (let blade = 0; blade < 5; blade++) {
      const turn = blade * 1.257 + spot % 7, [dx, dz] = [Math.cos(turn), Math.sin(turn)], lean = .12 + blade % 3 * .09;
      tones[(spot + blade) % 4].triangle([x + dx * .04 - dz * .035, y, z + dz * .04 + dx * .035], [x + dx * .04 + dz * .035, y, z + dz * .04 - dx * .035], [x + dx * lean * (1 + high), y + high * (1 - blade % 3 * .12), z + dz * lean * (1 + high)]);
    }
  }
}

/** 잔해의 무늬가 색에 곱하는 값의 평균. */
const rubbleTone = .89;
let debrisPaint;
/** 부순 콘크리트와 벽돌 조각: 8m 얼룩, 1.5m 무더기, 0.3m 조각을 땅의 자리로 겹친다. 먼 화면에서는 조각을 화소 크기에 맞춰 옅게 한다. */
function debrisMaterial() {
  if (debrisPaint) return debrisPaint;
  debrisPaint = new THREE.MeshStandardMaterial({ name: 'Site debris', vertexColors: true, roughness: .96, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  debrisPaint.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 rubbleAt;\n' + shader.vertexShader.replace('#include <project_vertex>', 'rubbleAt = (modelMatrix * vec4(transformed, 1.)).xyz;\n#include <project_vertex>');
    shader.fragmentShader = `varying vec3 rubbleAt;
      float rubbleHash(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
      float rubbleNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rubbleHash(i), rubbleHash(i + vec2(1., 0.)), f.x), mix(rubbleHash(i + vec2(0., 1.)), rubbleHash(i + 1.), f.x), f.y); }
      ` + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 rubbleP = mod(rubbleAt.xz, 4096.); float rubbleFar = fwidth(rubbleP.x) + fwidth(rubbleP.y);
      float stain = rubbleNoise(rubbleP * .13) * .6 + rubbleNoise(rubbleP * .31 + 7.) * .4, lump = rubbleNoise(rubbleP * .75 + 3.), grain = floor(rubbleNoise(rubbleP * 3.1) * 5.) / 5.;
      diffuseColor.rgb *= .62 + .55 * stain + .3 * (lump - .5) * (1. - smoothstep(.6, 3., rubbleFar)) + .7 * (grain - .4) * (1. - smoothstep(.06, .5, rubbleFar));
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.22, .86, .7), smoothstep(.62, .8, rubbleNoise(rubbleP * .5 + 19.)) * .55);`);
  };
  return plainLand(debrisPaint);
}

/** 한 칸에 선 것을 한 벌짜리 무리로 세운다. 조건표의 `parkPiece` 를 따라 모형, `solids` 의 상자들, 없음의 차례로 바뀐다. 거리는 칸의 상자에서 가장 가까운 곳까지로 잰다. */
function stand(group, name, geometry, material, solids) {
  const mesh = new THREE.InstancedMesh(geometry, material, 1), middle = new THREE.Vector3();
  mesh.setMatrixAt(0, new THREE.Matrix4());
  mesh.name = name;
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  Object.assign(mesh.userData, { far: { lod: [], impostor: solids }, middle: geometry.boundingBox.getCenter(middle).toArray(), wide: geometry.boundingSphere.radius, mirrored: true });
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
}

/** Draws every site of the tile: one mesh of earth and weeds, and what is built on them in cells of 64 m.
 * Returns how many there are and how many were drawn. */
export function* siteSteps(group, data, { ground, land, detail }) {
  const rows = (recordsOf(data)).filter(row => row.role === 'site' && row.ring?.length > 3), tally = { records: (recordsOf(data)).filter(row => row.role === 'site').length, drawn: 0, cranes: 0 };
  if (!rows.length) return tally;
  const street = areaIndex([...data.street.roadSurfaces, ...data.mobility.roads]), soil = new PaintedBatch(), debris = new PaintedBatch(), heaps = new Map(), parts = Parts.streamed();
  for (const row of rows) {
    const seed = hashId(row.id), area = areaOf(row.ring), box = boxAround(row.ring), work = underWork(row), item = { ring: row.ring, holes: row.holes ?? [] };
    if (!box) continue;
    const over = (x, z) => ground(x, z) + .07;
    const cleared = row.attrs?.phase === 'cleared';
    // The bare ground in patches of three browns, as dug and driven earth is.
    // 잔해가 덮인 터는 부순 콘크리트와 벽돌이 섞여 흙보다 밝고 잿빛이다. 흙과 풀 사진을 쓰지 않고 색만 칠한다.
    const bed = cleared ? debris : soil, tones = cleared ? ['#857d72', '#878075', '#837a6f'].map(hex => bed.in(new THREE.Color(hex))) : (work ? ['#9c9288', '#8d8379', '#a89e93'] : ['#98928a', '#8c897f', '#a29c92']).map(hex => soil.in(onEarth(hex))), patchy = Object.create(bed);
    patchy.triangle = (a, b, c) => tones[Math.abs(Math.round(Math.sin((a[0] + b[0] + c[0]) * .11 + seed) * 1.6 + Math.sin((a[2] + b[2] + c[2]) * .13) * 1.6)) % 3].triangle(a, b, c);
    patchy.floor(item, over, 3);
    yield;
    if (!work) weeds(soil, over, row.ring, area, seed);
    else {
      yield* fenceSteps(parts, row.ring, ground, street, seed);
      yield;
      const [u, v] = box.axes[0] && box.size[0] >= box.size[1] ? box.axes : [...box.axes].reverse(), [long, wide] = [Math.max(...box.size), Math.min(...box.size)];
      const inside = (x, z, room) => [[0, 0], [room, 0], [-room, 0], [0, room], [0, -room]].every(([dx, dz]) => containsPoint(item, [x + dx, z + dz])), used = [];
      const spot = (want, room) => {
        for (let index = 0; index < 40; index++) {
          const pick = hashId(row.id + want + index), x = box.middle[0] + u[0] * long * ((pick % 997) / 997 - .5) * .85 + v[0] * wide * (((pick >>> 10) % 991) / 991 - .5) * .85, z = box.middle[1] + u[1] * long * ((pick % 997) / 997 - .5) * .85 + v[1] * wide * (((pick >>> 10) % 991) / 991 - .5) * .85;
          if (!inside(x, z, room) || used.some(([px, pz, size]) => Math.hypot(x - px, z - pz) < size + room)) continue;
          used.push([x, z, room]);
          return [x, z];
        }
      };
      const turn = Math.atan2(u[1], u[0]);
      // 막 헐린 정비구역: 크레인은 아직 없고 덮어 둔 잔해 더미가 줄지어 있다.
      if (area >= craneSite && !cleared) {
        const place = spot('crane', 3.2);
        if (place) { towerCrane(parts, place, ground(...place), { high: 36 + seed % 4 * 4.8, jib: Math.min(46, Math.max(26, long * .8)), turn: seed % 628 / 100 }); tally.cranes++; }
      }
      const stacks = [['office', 4.2], ['bars', 4.4], ['beams', 3.6], ['boards', 1.8], ['bars', 4.4], ['boards', 1.8]].slice(0, Math.max(2, Math.min(6, Math.round(area / 160))));
      stacks.forEach(([kind, room], index) => {
        const place = spot(kind + index, room);
        if (!place) return;
        const floor = over(...place), dir = [Math.cos(turn), Math.sin(turn)];
        piles[kind](parts, (far, y, across = 0) => [place[0] + dir[0] * far - dir[1] * across, floor + y, place[1] + dir[1] * far + dir[0] * across], turn);
      });
      for (let index = 0; index < (cleared ? Math.min(36, Math.floor(area / 420)) : Math.min(4, Math.floor(area / 260) + 1)); index++) {
        const radius = 1.6 + (seed >>> index % 20) % 10 / (cleared ? 3 : 6), place = spot('heap' + index, radius);
        if (!place) continue;
        if (!cleared) { heap(bed, over, place, radius, seed + index); continue; }
        // 헐린 터의 잔해 더미는 칸마다 따로 담아, 멀면 더미 하나를 위로 좁은 상자 하나로 그린다.
        const tones = (index % 3 ? ['#4a4e50', '#3f4345', '#565a5b'] : ['#b9a994', '#a5947f', '#c9bcaa']).map(hex => new THREE.Color(hex)), key = place.map(value => Math.floor(value / cellSize)).join(':');
        if (!heaps.has(key)) heaps.set(key, { batch: new PaintedBatch(), solids: [] });
        const { batch, solids } = heaps.get(key);
        heap(batch, over, place, radius, seed + index, tones);
        solids.push(solidBox([radius * 1.7, radius * .5, radius * 1.36], [place[0], over(...place) - .05 + radius * .25, place[1]], tones[1], { rough: .96, taper: [.3, .3] }));
      }
    }
    tally.drawn++;
    yield;
  }
  const earth = addBatch(group, soil, land, { cast: true });
  yield;
  // 원 밖은 먼 땅이 맡는다(stand-ring.js).
  if (earth) { earth.name = 'Site earth'; earth.userData.ringed = true; }
  const cover = addBatch(group, debris, debrisMaterial(), { cast: true });
  if (cover) { cover.name = 'Site earth'; cover.userData.ringed = true; }
  yield;
  if (parts.index.length) {
    const material = partsMaterial('Site works', detail, [0, -1000, 0]);
    for (const cell of yield* cellPartSteps(parts, cellSize)) {
      const solids = yield* solidSteps(cell, { most: 96 });
      stand(group, 'Site works', compactParts(cell.geometry), material, solids);
    }
  }
  for (const { batch, solids } of heaps.values()) {
    const { geometry } = batch.mesh(debrisMaterial()), { position, color } = geometry.attributes, tones = new Float32Array(position.count * 3);
    for (let i = 0; i < tones.length; i++) tones[i] = color.getComponent(Math.floor(i / 3), i % 3);
    stand(group, 'Site debris', geometry, debrisMaterial(), yield* matchSteps(solids, { position: position.array, color: tones, index: geometry.index?.array ?? Uint32Array.from({ length: position.count }, (_, i) => i) }, { tint: rubbleTone }));
  }
  return tally;
}

/** Bare earth for sites and for the ground laid over a tunnel: the photographed earth of the map's ground with its own colours on the corners. */
export const earthMaterial = groundOptions => plainLand(new THREE.MeshStandardMaterial({ ...groundOptions, name: 'Bare earth', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
