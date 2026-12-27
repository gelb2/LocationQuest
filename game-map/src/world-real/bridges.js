import { drain } from './steps.js';
import * as THREE from 'three';
import { GeometryBatch, addBatch, ownership } from './geometry.js';
import { besideDeck, bigDeck, deckRails, deckThickness, openRails, railTop } from '../mapped/bridge-details.js';
import { railContactSteps } from './bridge-contacts.js';
import { beam, hanBridge, medianStrip, onFootway, towerAndCables } from './han-bridges.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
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

const railCell = 240, railName = 'Bridge rails';
/** 긴 다리의 난간 살은 수천 개다. 240m 칸마다 묶음을 나눠 시야 밖의 칸은 그리지 않는다. */
function boxesBetween(group, positions, material, name) {
  if (!positions.length)return;
  if (group.addCutBoxes) return group.addCutBoxes(positions, material);
  const geometry = new THREE.BoxGeometry(1,1,1), cells = new Map();
  for (const position of positions) {
    const [a, b] = position, key = Math.floor((a[0] + b[0]) / 2 / railCell) + ',' + Math.floor((a[2] + b[2]) / 2 / railCell);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(position);
  }
  for (const own of cells.values()) boxRow(group, geometry, own, material, name);
}
function boxRow(group, geometry, positions, material, name) {
  const mesh=new THREE.InstancedMesh(geometry,material,positions.length);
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
  if(ownership.on)mesh.userData.rails=true;
  if(name===railName)thinInShadow(mesh);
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

/** Raised footways along the rails of a road bridge. */
function footway(batch, deck, { start, end, normal }, y, record) {
  if (record && !onFootway(record, start, end)) return;
  const inside = [1, -1].find(sign => containsPoint(deck, [0, 1].map(axis => (start[axis] + end[axis]) / 2 + normal[axis] * sign * 2)));
  if (!inside || deck.widthM < 8) return;
  const wide = record?.footway.wide ?? Math.min(2.8, deck.widthM * .16);
  const at = ([x, z], depth, lift) => [x + normal[0] * inside * depth, y + lift, z + normal[1] * inside * depth];
  const line = shortened([start, end]);
  for (let i = 1; i < line.length; i++) {
    const from = line[i - 1], to = line[i];
    const [a, b, c, d] = [at(from, 0, .17), at(to, 0, .17), at(to, wide, .17), at(from, wide, .17)];
    const [e, f] = [at(to, wide, 0), at(from, wide, 0)];
    for (const triangle of [[a, b, c], [a, c, d], [d, c, e], [d, e, f]]) batch.triangle(...triangle);
  }
}

export const assembleBridges = (...args) => drain(bridgeSteps(...args));

export function* bridgeSteps(group, bridges, water, mats, waterY = 0, own = () => false, lines = []) {
  const roads = new GeometryBatch(), paths = new GeometryBatch(), footways = new GeometryBatch(), sides = new GeometryBatch(), rails = [], curbs = [], stones = [];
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
      if (road) footway(footways, item, run, y, record);
      // A photographed bridge brings its own rails.
      if (own(item, run)) continue;
      for (let i = 1; i < line.length; i++) {
        const from = line[i - 1], to = line[i];
        // 큰 다리의 연석은 옆면과 한 묶음에 넣어 드로우콜을 줄인다.
        if (big) beam(sides, at(from, .045), at(to, .045), .38, .19);
        else curbs.push([at(from, .045), at(to, .045), .38, .19]);
        rails.push([at(from, railTop - .055), at(to, railTop - .055), .18, .11]);
        rails.push([at(from, .56), at(to, .56), .12, .09]);
      }
      for (const point of posts) rails.push([at(point, 0), at(point, 1.14), .15, .16]);
    }
  }
  yield;
  const add = (batch, material, name, options) => { const mesh = addBatch(group, batch, material, options); if (mesh) mesh.name = name; };
  add(roads, mats.deck, 'Bridge decks', { cast: true });
  add(paths, mats.bridge, 'Bridge paths', { cast: true });
  add(footways, mats.footway, 'Bridge footways');
  add(sides, mats.bridge, 'Bridge sides', { cast: true });
  boxesBetween(group, curbs, mats.bridge, 'Bridge curbs');
  boxesBetween(group, stones, mats.bridge, 'Stepping stones');
  boxesBetween(group, rails, mats.darkMetal, railName);
}
