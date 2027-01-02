import { drain } from './steps.js';
import * as THREE from 'three';
import { GeometryBatch, addBatch, ownership } from './geometry.js';
import { besideDeck, bigDeck, deckRails, deckThickness, footwayRuns, openRails, railTop } from '../mapped/bridge-details.js';
import { railContactSteps } from './bridge-contacts.js';
import { beam, hanBridge, medianStrip, onFootway, towerAndCables } from './han-bridges.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { box } from './detail-range/boxes.js';
import { thinInShadow } from './shadow-area.js';

/** 다리의 긴 면을 자르는 길이(m). 그리는 끝을 넘은 꼭짓점이 하나라도 있으면 그 삼각형은 거의 통째로 사라진다(draw-reach.js). 한강 다리의 상판은 한 변이 1,222m다. */
export const longestFace = 64;

/** 점과 점 사이를 `longestFace` 아래로 될 때까지 반으로 나눈 줄. 바닥(`GeometryBatch.floor`)과 같은 자리에서 나눠 상판과 옆면 사이에 틈이 없다. */
export function shortened(line) {
  const out = [line[0]];
  const add = (a, b) => {
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) > longestFace) {
      const middle = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      add(a, middle);
      add(middle, b);
    } else out.push(b);
  };
  for (let i = 1; i < line.length; i++) add(line[i - 1], line[i]);
  return out;
}

const railName = 'Bridge rails';
/** 두 점을 잇는 상자들. 난간 살은 긴 다리 하나에 수천 개다. 64m 칸으로 나눠 가까운 것만 세우고, 먼 것은 상자 묶음에 적는다(detail-range/crowds.js). 고르는 셰이더가 재질에 붙으므로 `material` 은 이 상자들만 쓴다. */
function boxesBetween(group, positions, material, name, far) {
  if (!positions.length)return;
  if (group.addCutBoxes) return group.addCutBoxes(positions, material);
  const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),material,positions.length);
  const unit=new THREE.Vector3(1,0,0);
  const helper=new THREE.Object3D();
  positions.forEach(([a,b,width,height],index)=>{
    const diff=new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    helper.position.set((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);
    helper.quaternion.setFromUnitVectors(unit,diff.clone().normalize());
    helper.scale.set(diff.length(),height,width);helper.updateMatrix();
    mesh.setMatrixAt(index,helper.matrix);
  });
  mesh.name=name;
  if(far)mesh.userData.far={ lod: [], impostor: [box([1, 1, 1], [0, 0, 0], ...far)] };
  if(ownership.on)mesh.userData.rails=true;
  // 난간은 강 거울에서 빠지고, 물 위에 놓인 징검돌은 비친다.
  if(name===railName)thinInShadow(mesh);else mesh.userData.mirrored=true;
  mesh.instanceMatrix.needsUpdate=true;mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
}

/** A row of flat stones a stride apart, their tops just above the water. */
function steppingStones({ endpoints: [[ax, az], [bx, bz]], widthM }, waterY) {
  const length = Math.hypot(bx - ax, bz - az), count = Math.floor(length / .95), wide = widthM * .42, [dx, dz] = [(bx - ax) / length, (bz - az) / length];
  return Array.from({ length: count }, (_, index) => {
    const at = (index + .5) * length / count, [x, z] = [ax + dx * at, az + dz * at];
    return [[x - dz * wide / 2, waterY, z + dx * wide / 2], [x + dz * wide / 2, waterY, z - dx * wide / 2], .62, .74 + index % 3 * .05];
  });
}

/** Raised footways along the rails of a road bridge. A ramp at the deck's level takes its part away, and a cut end narrows over its own width. */
function footway(batch, deck, { start, end, normal }, y, record, lines) {
  if (record && !onFootway(record, start, end)) return;
  const inside = [1, -1].find(sign => containsPoint(deck, [0, 1].map(axis => (start[axis] + end[axis]) / 2 + normal[axis] * sign * 2)));
  if (!inside || deck.widthM < 8) return;
  const wide = record?.footway.wide ?? Math.min(2.8, deck.widthM * .16);
  const at = ([x, z], depth, lift) => [x + normal[0] * inside * depth, y + lift, z + normal[1] * inside * depth];
  for (const run of footwayRuns(deck, { start, end }, lines, [normal[0] * inside, normal[1] * inside], wide)) {
    const length = Math.hypot(run.end[0] - run.start[0], run.end[1] - run.start[1]), point = s => [0, 1].map(axis => run.start[axis] + (run.end[axis] - run.start[axis]) * s / length);
    const deep = s => Math.min(wide, run.cut[0] ? s : wide, run.cut[1] ? length - s : wide);
    const turns = [run.cut[0] && wide, run.cut[1] && length - wide, run.cut[0] && run.cut[1] && length / 2].filter(s => s > 0 && s < length);
    const stops = [...new Set([0, ...turns, length])].sort((a, b) => a - b);
    const line = stops.slice(1).reduce((list, s, i) => [...list, ...shortened([point(stops[i]), point(s)]).slice(1).map(p => [p, Math.hypot(p[0] - run.start[0], p[1] - run.start[1])])], [[run.start, 0]]);
    for (let i = 1; i < line.length; i++) {
      const [[from, s0], [to, s1]] = [line[i - 1], line[i]];
      const [a, b, c, d] = [at(from, 0, .17), at(to, 0, .17), at(to, deep(s1), .17), at(from, deep(s0), .17)];
      const [e, f] = [at(to, deep(s1), 0), at(from, deep(s0), 0)];
      for (const triangle of [[a, b, c], [a, c, d], [d, c, e], [d, e, f]]) batch.triangle(...triangle);
    }
  }
}

export const assembleBridges = (...args) => drain(bridgeSteps(...args));

export function* bridgeSteps(group, bridges, water, mats, waterY = 0, own = () => false, lines = []) {
  const roads = new GeometryBatch(), paths = new GeometryBatch(), footways = new GeometryBatch(), sides = new GeometryBatch(), rails = [], stones = [];
  for (const item of bridges) {
    yield;
    ownership.id = item.id;
    if (item.stones) {
      stones.push(...steppingStones(item, waterY));
      continue;
    }
    const y = item.deckY, road = item.widthM >= (item.source === 'bridges' ? 8 : 6);
    sides.walls({ ...item, ring: shortened(item.ring), holes: item.holes.map(shortened) }, y - deckThickness, y);
    const at = ([x, z], height) => [x, y + height, z];
    const big = bigDeck(item), record = hanBridge(item.id), beside = big ? besideDeck(item, bridges, lines) : undefined;
    // 한강 다리 하나는 옆 상판 찾기, 난간 줄 세우기, 바닥 깔기가 저마다 몇 ms라 사이에서 쉰다. 도형을 쓰기 전에 주인을 이 다리로 되돌린다.
    if (big) yield;
    const railRuns = openRails(item, deckRails(item, water, beside), lines);
    if (big) { yield; ownership.id = item.id; }
    if (record) {
      towerAndCables(sides, record, y, waterY - 1.5);
      medianStrip(footways, record, y);
    }
    (road ? roads : paths).floor(item, () => y, longestFace, 16);
    if (big) { yield; ownership.id = item.id; }
    if (road && item.crossesWater) {
      // 투명한 접지 그림자는 절단할 때 쓰지 않는다. 원래 재질·도형·메시의 난수 순서만 유지한다.
      if (!group.addCutBatch) yield* railContactSteps(group, item, railRuns);
      else if (railRuns.length) for (let i = 0; i < 12; i++) Math.random();
    }
    for (const run of railRuns) {
      const { start, end, posts } = run, line = shortened([start, end]);
      if (road) footway(footways, item, run, y, record, lines);
      // A photographed bridge brings its own rails.
      if (own(item, run)) continue;
      for (let i = 1; i < line.length; i++) {
        const from = line[i - 1], to = line[i];
        // 연석은 옆면과 한 묶음에 넣어 드로우콜을 줄인다.
        beam(sides, at(from, .045), at(to, .045), .38, .19);
        rails.push([at(from, railTop - .055), at(to, railTop - .055), .18, .11]);
        rails.push([at(from, .56), at(to, .56), .12, .09]);
      }
      for (const point of posts) rails.push([at(point, 0), at(point, 1.14), .15, .16]);
    }
    // 이어지는 데가 없이 끝나는 보행 상판은 끝을 난간으로 막는다.
    for (const [from, to] of item.caps ?? []) {
      rails.push([at(from, railTop - .055), at(to, railTop - .055), .18, .11], [at(from, .56), at(to, .56), .12, .09]);
      for (const point of [from, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], to]) rails.push([at(point, 0), at(point, 1.14), .15, .16]);
    }
  }
  yield;
  const add = (batch, material, name, options) => { const mesh = addBatch(group, batch, material, options); if (mesh) mesh.name = name; };
  add(roads, mats.deck, 'Bridge decks', { cast: true });
  add(paths, mats.span, 'Bridge paths', { cast: true });
  add(footways, mats.footway, 'Bridge footways');
  add(sides, mats.span, 'Bridge sides', { cast: true });
  boxesBetween(group, stones, mats.stone, 'Stepping stones', ['#a9aba6', { rough: .7 }]);
  boxesBetween(group, rails, mats.darkMetal, railName, ['#53645d', { rough: .52, metal: .44 }]);
}
