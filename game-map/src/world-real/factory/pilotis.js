// 필로티(설계 1.6의 entrance.type = pilotis): 1층 벽을 세우지 않고 기둥, 안쪽 벽, 천장, 주차칸의 차, 공동 현관을 만든다.
// buildings.js·geometry.js를 건드리지 않으려고 두 쪽으로 나눈다: pilotisItems가 벽을 둘째 층부터 올리게 건물 값을 바꾸고(밑이 gh만큼 뜨고 층수가 하나 준다),
// pilotisSteps가 비워진 1층에 기둥·안쪽 벽·차를 짓는다. tile-shapes.js(작업자)와 시연 거리가 둘 다 부른다.
import { Color, InstancedMesh, Object3D, Vector3 } from 'three';
import { carMaterial, carModel } from '../car-model.js';
import { paints, parkedKinds } from '../parked-cars.js';
import { PaintedBatch, addBatch, ownership, triangulate } from '../geometry.js';
import { relief, wallFrame, face } from '../street-buildings/exterior-geometry.js';
import { offset as insetRing } from '../jongno/facade-kit.js';
import { containsPoint } from '../../mapped/polygon-coverage.js';
import { hashId } from '../../mapped/spatial.js';

export const PILOTIS_HEIGHT = 3;
/** 둘째 층 바닥 아래로 보가 내려오는 깊이. 들어 올린 벽은 여기까지 내려와 보의 앞면을 덮고, 기둥은 그 밑에서 선다. */
export const beamDepth = .5;
export const isPilotis = item => item.settings?.entrance?.type === 'pilotis' && (item.floors ?? 1) >= 2 && item.heightM > PILOTIS_HEIGHT + 2.4;

/** 벽을 둘째 층부터 올리는 건물 값: 바닥이 gh 떠 있고 층이 하나 적다. 지붕 높이는 그대로다. */
export const pilotisItems = buildings => buildings.map(item => isPilotis(item)
  ? { ...item, baseY: item.baseY + PILOTIS_HEIGHT, heightM: item.heightM - PILOTIS_HEIGHT, floors: item.floors - 1, pilotis: { floor: item.baseY, from: item } }
  : item);

// 지도의 지붕·타일 재질은 사진 속 콘크리트(노랗다)에 곱하는 색을 쓴다.
const concreteAverage = new Color('#8b826e');
const onConcrete = hex => { const c = new Color(hex); return c.setRGB(c.r / concreteAverage.r, c.g / concreteAverage.g, c.b / concreteAverage.b); };
const [slabColor, darkColor, paleColor, doorColor, frameColor, wallColor] = ['#aaa79e', '#4d4f50', '#bfbcb2', '#36505a', '#2f3436', '#8d8a82'].map(onConcrete);
const carColors = ['#c9ccd0', '#2b2f36', '#8b1e1e', '#e9e9e5', '#3c5a7a', '#6a6f73'].map(onConcrete);

const reach = ([px, pz], [ax, az], [bx, bz]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(px - ax - dx * t, pz - az - dz * t); };
const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);

/** 윤곽 안이거나 벽에서 6cm 안인가. */
const within = (ring, x, z) => containsPoint({ ring, holes: [] }, [x, z]) || ring.some((point, i) => i && reach([x, z], ring[i - 1], point) < .06);

/** 벽에서 안으로 `metres` 들인 면들. 뾰족하거나 좁은 자리에서 바깥 벽까지 밀려난 면은 뺀다. */
function innerFaces(ring, metres) {
  const inner = insetRing(ring, metres), faces = [];
  for (let i = 1; i < inner.length; i++) {
    const a = inner[i - 1], b = inner[i];
    let clear = containsPoint({ ring, holes: [] }, a) && containsPoint({ ring, holes: [] }, b);
    for (let k = 1; clear && k < ring.length; k++) {
      const c = ring[k - 1], d = ring[k];
      clear = !(side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) && Math.min(reach(a, c, d), reach(b, c, d), reach(c, a, b), reach(d, a, b)) > .05;
    }
    if (clear) faces.push([a, b]);
  }
  return { faces, whole: faces.length === inner.length - 1 };
}

// 기둥과 벽의 밑은 딛는 땅보다 이만큼 더 내려간다. 그려진 땅은 잰 땅과 조금 다르다.
const sunk = .25;
/** 차 한 대가 덮는 땅의 높이차가 이보다 크면 세우지 않는다. 바퀴가 10cm 넘게 뜨거나 묻힌다. */
const levelGround = .2;

/** 비워진 1층의 기둥·안쪽 벽·천장·차·현관. material은 꼭짓점 색을 읽는 재질(지도의 roofTile). `ground` 가 없으면 1층 바닥이 평평하다고 본다. */
export function* pilotisSteps(group, buildings, material, { ground } = {}) {
  const batch = new PaintedBatch({ textured: false }), concrete = batch.in(slabColor), dark = batch.in(darkColor), pale = batch.in(paleColor), door = batch.in(doorColor), frame = batch.in(frameColor);
  const cars = [];
  /** 네 바퀴가 딛는 땅에 차를 세운다. 땅이 기울어 바퀴가 뜨거나 천장에 닿는 자리는 비운다. */
  const park = (x, z, turn, pick, land, ceiling) => {
    const c = Math.cos(turn), s = Math.sin(turn), wheels = [[1.35, .75], [1.35, -.75], [-1.35, .75], [-1.35, -.75]].map(([u, v]) => land(x + c * u + s * v, z - s * u + c * v));
    const low = Math.min(...wheels), high = Math.max(...wheels);
    if (high - low > levelGround || high + 1.8 > ceiling) return;
    cars.push([x, (low + high) / 2, z, turn, pick % paints.length, parkedKinds[pick % parkedKinds.length] === 'suv' ? 'suv' : 'sedan']);
  };
  for (const item of buildings) {
    if (!item.pilotis) continue;
    yield;
    ownership.id = item.pilotis.from.id;
    const source = item.pilotis.from, floor = item.pilotis.floor, top = floor + PILOTIS_HEIGHT, seed = hashId(source.id);
    const ring = source.ring, edges = [];
    for (let i = 1; i < ring.length; i++) { const wall = wallFrame(ring[i - 1], ring[i]); if (wall.length > .6) edges.push(wall); }
    // 천장: 둘째 층 바닥의 밑면.
    const { points, faces } = triangulate({ ring, holes: [] });
    for (const f of faces) concrete.triangle(...f.toReversed().map(i => [points[i].x, top, points[i].y]));
    const land = ground ?? (() => floor), ceiling = top - beamDepth, posts = [];
    // 기둥: 둘레를 따라 3.2 m쯤마다 0.45 m 모서리 기둥. 깎은 모서리의 짧은 변에서 둘이 붙어 서지 않게 1.2 m 안에는 하나만 둔다. 밑은 네 귀가 딛는 땅까지 내린다.
    for (const wall of edges) {
      const count = Math.max(1, Math.round(wall.length / 3.2));
      // 끝 모서리의 기둥은 다음 변의 첫 기둥이 맡는다. 윗면은 천장에 붙어 보이지 않는다.
      for (let k = 0; k < count; k++) {
        const x = wall.x(k ? wall.length * k / count : .24, -.23), z = wall.z(k ? wall.length * k / count : .24, -.23);
        if (posts.some(([px, pz]) => Math.hypot(px - x, pz - z) < 1.2)) continue;
        // 뾰족한 모서리에서는 기둥의 안쪽 귀가 옆 벽 밖으로 나간다. 귀 넷이 모두 윤곽 안에 드는 자리까지 벽을 따라 옮긴다.
        const start = k ? wall.length * k / count - .24 : 0, from = [0, .3, .6, .9].map(step => start + step).find(from => from + .3 < wall.length && [from, Math.min(wall.length, from + .48)].every(u => within(ring, wall.x(u, -.46), wall.z(u, -.46))));
        if (from === undefined) continue;
        const to = Math.min(wall.length, from + .48);
        posts.push([x, z]);
        const bottom = Math.min(...[from, to].flatMap(u => [0, -.46].map(v => land(wall.x(u, v), wall.z(u, v))))) - sunk;
        if (bottom < ceiling - .3) relief(concrete, wall, from, to, bottom, ceiling, -.46, 0, false);
      }
    }
    // 보의 앞면은 들어 올린 벽이 대신한다. 같은 면에 겹쳐 그리면 얼룩이 진다. 밑에서 올려다볼 때 벽 뒤가 비치지 않게 안쪽 면만 둔다.
    for (const [a, b] of innerFaces(ring, .5).faces) concrete.walls({ ring: [b, a], holes: [] }, ceiling, top);
    // 안쪽 벽: 둘레에서 안으로 들어간 곳(가장 좁은 폭의 3분의 1, 최대 5 m)에 바깥을 향한 벽을 친다. 이 사이가 주차칸이다.
    const widths = edges.map(w => w.length);
    let depth = Math.min(5, Math.max(2.4, Math.min(...widths.filter(v => v > 3), 9) * .34));
    // 좁거나 오목한 자리에서 반대쪽 벽 밖으로 나가면 덜 들인다. 그래도 나가는 면은 세우지 않는다.
    let inner = innerFaces(ring, depth);
    for (let turn = 0; turn < 2 && !inner.whole; turn++) inner = innerFaces(ring, depth *= .6);
    const shade = batch.in(wallColor), innerEdges = [];
    for (const [a, b] of inner.faces) {
      const wall = wallFrame(a, b), bottom = Math.min(...[0, .25, .5, .75, 1].map(t => land(wall.x(wall.length * t, 0), wall.z(wall.length * t, 0)))) - sunk;
      if (bottom > ceiling - .3) continue;
      shade.walls({ ring: [a, b], holes: [] }, bottom, ceiling);
      if (wall.length > 2) innerEdges.push(wall);
    }
    // 공동 현관: 안쪽 벽의 가장 긴 변 가운데에 유리문 두 쪽과 틀, 작은 차양.
    const lobby = innerEdges.reduce((b, w) => w.length > (b?.length ?? 0) ? w : b, undefined);
    const c = lobby && lobby.length * (.25 + seed % 40 / 100), half = .95, before = lobby && [-1.03, 0, 1.03].flatMap(u => [.05, .5].map(v => land(lobby.x(c + u, v), lobby.z(c + u, v)))), step = lobby && Math.max(...before);
    // 문은 문 앞 땅에 딛고 서고 차양 밑에서 끝난다. 비탈에 묻혀 문이 설 높이가 안 되거나 문 앞이 가파르면 현관을 두지 않는다.
    const high = lobby && step - Math.min(...before) < .3 ? Math.min(2.4, ceiling - .15 - step) : 0;
    if (high >= 1.9) {
      const lintel = step + high, awning = Math.min(ceiling, step + 2.7);
      face(door, lobby, c - half, c + half, step - .3, lintel - .1, .04);
      relief(frame, lobby, c - half - .08, c - half, step - .3, lintel, 0, .12); relief(frame, lobby, c + half, c + half + .08, step - .3, lintel, 0, .12); relief(frame, lobby, c - half - .08, c + half + .08, lintel - .1, lintel, 0, .12); relief(frame, lobby, c - .03, c + .03, step - .3, lintel - .1, 0, .1);
      relief(pale, lobby, c - 1.3, c + 1.3, awning - .15, awning, 0, .9);
    }
    // 주차한 차: 가장 긴 바깥 변을 따라 2.6 m마다 벽을 향해 머리를 박은 차 몇 대. 차 길이는 주차칸 깊이 안에 든다.
    const longest = edges.reduce((b, w) => w.length > (b?.length ?? 0) ? w : b, undefined);
    if (longest) {
      // 지도가 주차장에 쓰는 같은 차 모형(car-model.js). 깊이 4.7 m 이상이면 머리를 안쪽 벽에 박고, 얕으면 벽을 따라 나란히 세운다.
      const slots = Math.floor((longest.length - 1) / 2.7), [o0, , o1] = [longest.at(0, 0, 0), 0, longest.at(0, 0, 1)], out = [o1[0] - o0[0], o1[2] - o0[2]];
      // 깊이가 4.7 m보다 얕으면 벽을 따라 나란히 세운다(차 길이 방향이 벽과 같다).
      if (depth < 4.7) for (let k = 0, along = Math.floor((longest.length - 1.4) / 5.4); k < along; k++) {
        if ((seed >>> k) % 4 === 0) continue;
        const u = 1.2 + 5.4 * k + 2.5, [x, , z] = longest.at(u, floor, -(depth - .2 - 1.0)), pick = (seed + k * 7) >>> 0, [t0, , t1] = [longest.at(0, 0, 0), 0, longest.at(1, 0, 0)];
        park(x, z, Math.atan2(-(t1[2] - t0[2]), t1[0] - t0[0]), pick, land, ceiling);
      }
      else for (let k = 0; k < slots; k++) {
        if ((seed >>> k) % 4 === 0) continue;
        const u = .9 + 2.7 * k + 1.35, [x, , z] = longest.at(u, floor, -(depth - .2 - 2.25)), pick = (seed + k * 7) >>> 0;
        park(x, z, Math.atan2(out[1], -out[0]), pick, land, ceiling);
      }
    }
  }
  const mesh = addBatch(group, batch, material, { cast: true });
  if (mesh) mesh.name = 'Pilotis';
  // 작업자에서는 인스턴스 메쉬를 화면으로 넘길 수 없다: 차의 자리만 넘기고(group.cars) 화면이 pilotisCars로 세운다.
  if (group.cars) { group.cars.push(...cars); return; }
  if (cars.length) { yield; return pilotisCars(group, cars); }
}

/** 필로티 주차칸의 차: [x, y, z, 방향, 색 번호, 종류]마다 한 대. 천장 아래라 길에서 가까이 볼 때만 보인다: 카메라 140 m 안의 차만 그린다. 돌려주는 함수를 카메라가 움직일 때 부른다. */
export function pilotisCars(group, cars, reach = 140) {
  if (!cars?.length) return () => {};
  const carPaint = carMaterial('Car paint'), place = new Object3D(), eye = new Vector3(), sets = [];
  for (const kind of ['sedan', 'suv']) {
    const own = cars.filter(car => car[5] === kind);
    if (!own.length) continue;
    const mesh = new InstancedMesh(carModel(kind, false), carPaint, own.length);
    mesh.setColorAt(0, paints[0]);
    // 건물 밑이라 해가 거의 들지 않는다. 그림자를 드리우지 않는다.
    mesh.name = 'Pilotis cars'; mesh.receiveShadow = true; mesh.count = 0; mesh.visible = false;
    group.add(mesh);
    sets.push({ own, mesh });
  }
  const last = new Vector3(Infinity, 0, 0);
  let inBattle;
  const fill = (camera, tank) => {
    eye.copy(tank ?? camera.position); // 조각 좌표의 카메라다(tile.camera).
    if (inBattle === Boolean(tank) && last.distanceTo(eye) < 12) return;
    inBattle = Boolean(tank);
    last.copy(eye);
    for (const { own, mesh } of sets) {
      let count = 0;
      for (const car of own) {
        const [x, y, z, facing, color] = car;
        if (Math.hypot(x - eye.x, y - eye.y, z - eye.z) > reach * (tank ? (car.shown ? 1.075 : .925) : 1)) { car.shown = false; continue; }
        car.shown = true;
        place.position.set(x, y, z); place.rotation.y = facing; place.updateMatrix();
        mesh.setMatrixAt(count, place.matrix); mesh.setColorAt(count++, paints[color]);
      }
      mesh.count = count; mesh.visible = count > 0; mesh.boundingSphere = null;
      if (count) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; }
    }
  };
  /** 전투: 탱크가 밟은 차를 빼고 [x, y, z, 방향, 색, 종류] 목록을 준다. */
  fill.take = test => {
    const taken = [];
    for (const { own } of sets) for (let i = own.length - 1; i >= 0; i--) if (test(own[i][0], own[i][2])) taken.push(...own.splice(i, 1));
    if (taken.length) last.x = Infinity;
    return taken;
  };
  if (group.userData) group.userData.pilotis = fill;
  return fill;
}
