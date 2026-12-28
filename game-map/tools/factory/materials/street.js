// 시연 거리: 지도가 쓰는 같은 코드(buildingSteps, foundationSteps, groundFloorSteps, facadePropSteps, buildingDetailSteps)로
// 건물 열두 채를 짓는다. 광주 건물과 같은 창 셰이더, 1층 상가, 벽 부속, 옥상 설비를 그대로 부른다. vite 개발 서버가 연다.
import * as THREE from 'three';
import { tileMaterials } from '/src/world-real/materials.js';
import { buildingSteps, foundationSteps } from '/src/world-real/buildings.js';
import { groundFloorSteps } from '/src/world-real/ground-floor.js';
import { facadePropSteps, makeFacadeProps, streetIndex } from '/src/world-real/facade-props.js';
import { buildingDetailSteps } from '/src/world-real/building-details.js';
import { makeRoofProps, roofLists } from '/src/world-real/roof-props.js';
import { mappedLighting } from '/src/world-real/lighting.js';
import { regionLight } from '/src/lighting.js';
import { areaIndex } from '/src/mapped/area-index.js';
import { drain } from '/src/world-real/steps.js';
import { pilotisItems, pilotisSteps } from '/src/world-real/factory/pilotis.js';
import { settingsOf } from '/src/world-real/factory/exterior.js';
import { faces } from '/src/world-real/jongno/facade-kit.js';
import { detailLayer } from '/src/world-real/detail-range.js';

const query = new URLSearchParams(location.search), mode = query.get('mode') ?? 'legacy', time = query.get('time') ?? 'day', view = query.get('view') ?? 'close', pick = query.get('b') ?? 'A';
const W = +(query.get('w') ?? 960), H = +(query.get('h') ?? 600);
const t7 = query.get('t7'), t7style = +(query.get('style') ?? 0), t6 = query.get('t6') ?? t7, side = query.get('side');   // t6: 줄눈 시험용 벽 한 채(빛이 왼쪽/오른쪽)
const kindsTest = query.get('kinds');   // roof | door: 같은 건물 열 채에 지붕이나 출입구 열 종류를 하나씩
const kindList = { roof: ['flat', 'gable', 'hip', 'shed', 'vault', 'dome', 'mansard', 'sawtooth', 'pyramid', 'hanok'], door: ['glass', 'steel', 'shops', 'shutter', 'pilotis', 'canopy', 'arch', 'gate', 'open', 'none'] }[kindsTest];
const set = t6 ? { A: { item: { id: 'gis_buildings/11230000999', source: 'gis_buildings', ring: [[0, 0], [24, 0], [24, 8], [0, 8], [0, 0]], holes: [], heightM: t7 ? 9.6 : 7.2, floors: t7 ? 3 : 2, use: t7 ? '단독주택' : '근린생활시설', structure: '철근콘크리트구조', year: 1990, roof: 'flat', shops: [] } } } : kindsTest ? Object.fromEntries(kindList.map((name, n) => [String.fromCharCode(65 + n), { item: { id: 'gis_buildings/11230000' + String(900 + n), source: 'gis_buildings', ring: [[0, 0], [10, 0], [10, 8], [0, 8], [0, 0]], holes: [], heightM: kindsTest === 'door' ? 9.6 : 7.2, floors: kindsTest === 'door' ? 3 : 2, use: kindsTest === 'door' && name === 'shutter' ? '창고시설' : '단독주택', structure: '철근콘크리트구조', year: 1998, roof: 'flat', shops: [], kindName: name } }])) : await (await fetch('./cheongnyangni.json')).json();
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setSize(W, H); renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
const mats = await tileMaterials(renderer, { finishes: mode === 'array' });
// T7의 광주 쪽: 모든 건물이 지금 팔레트 한 종류(style)의 재질을 쓴다.
if (t7 && mode === 'legacy') mats.facades = Array.from({ length: mats.facades.length }, () => mats.facades[t7style]);

// 건물마다 긴 변이 길을 보게 돌려 두 줄로 세운다: 북쪽 줄은 남쪽(+z)을 보고 남쪽 줄은 북쪽을 본다.
const keys = Object.keys(set), buildings = [], placed = {}, gap = 4;
let xs = [0, 0];
keys.forEach((key, n) => {
  const { item } = structuredClone(set[key]), ring = item.ring.slice(0, -1);
  const list = faces([...ring, ring[0]]), longest = list.reduce((b, e) => e.length > b.length ? e : b, list[0]);
  // 가장 긴 변의 바깥 법선이 +z가 되게 돌린다.
  const angle = Math.atan2(longest.nx, longest.nz), c = Math.cos(angle), s = Math.sin(angle);
  const cx = ring.reduce((a, p) => a + p[0], 0) / ring.length, cz = ring.reduce((a, p) => a + p[1], 0) / ring.length;
  const turned = ring.map(([x, z]) => [(x - cx) * c - (z - cz) * s, (x - cx) * s + (z - cz) * c]);
  const minX = Math.min(...turned.map(p => p[0])), maxX = Math.max(...turned.map(p => p[0])), minZ = Math.min(...turned.map(p => p[1])), maxZ = Math.max(...turned.map(p => p[1]));
  const row = n % 2, width = maxX - minX, start = xs[row];
  xs[row] += width + gap;
  // 북쪽 줄: 앞면(+z)이 z = -5에 오게 옮긴다. 남쪽 줄: 180도 돌려 앞면이 z = 15에서 북쪽(-z)을 보게 한다.
  const move = row === 0 ? ([x, z]) => [x - minX + start, z - maxZ - 5] : ([x, z]) => [-x + maxX + start, -z + 15 + maxZ];
  const out = turned.map(move);
  out.push(out[0]);
  const point = move([0, 0]);
  const built = { ...item, ring: out, holes: [], point, role: 'yes', baseY: 0, sourceVersion: 1, shops: item.shops ?? [] };
  // 설정이 있으면 마감 배열 재질을 쓴다(shape 단계가 낼 설정의 같은 형식): 외벽 목록 5.2의 규칙으로 고른 이름.
  if (mode === 'array') built.settings = settingsOf(built);
  if (t7 && mode === 'legacy') built.settings = { entrance: { type: 'none' } };
  if (t6 && mode === 'array') built.settings = { facade: { preset: t6, window: 'none' }, entrance: { type: 'none' }, roof: { shape: 'flat', color: '#8b8e88' } };
  if (kindsTest) built.settings = { facade: { preset: 'render-white' }, entrance: { type: kindsTest === 'door' ? item.kindName : 'steel' }, roof: { shape: kindsTest === 'roof' ? item.kindName : 'flat', color: '#7b4b3a', material: 'tile' } };
  buildings.push(built); placed[key] = { item: built, row, width };
});

const data = { structures: { buildings }, street: { roadSurfaces: [{ id: 'road', ring: [[-40, 0], [xs[0] + xs[1], 0], [xs[0] + xs[1], 10], [-40, 10], [-40, 0]], holes: [] }], parkingLots: [] }, mobility: { roads: [] } };
const group = new THREE.Group(); scene.add(group);
const replaced = new Set(), faced = () => false, ground = () => 0, owner = {};
// 필로티 건물은 벽을 둘째 층부터 올리고 1층은 pilotisSteps가 짓는다(지도 작업자와 같은 순서).
const raised = pilotisItems(buildings);
drain(buildingSteps(group, raised, mats, replaced));
drain(pilotisSteps(group, raised, mats.roofTile, { ground }));
drain(foundationSteps(group, raised, ground, mats.foundation, replaced));
const roofs = makeRoofProps(), props = makeFacadeProps();
scene.add(roofs.group, props.group);
const lists = roofLists();
drain(buildingDetailSteps(group, { ...data, structures: { buildings: raised } }, replaced, faced, lists));
for (const kind in lists) lists[kind] = new Float32Array(lists[kind]);
roofs.add(owner, [0, 0], lists);
const shops = drain(groundFloorSteps(group, data, ground, replaced, faced));
const propLists = drain(facadePropSteps(raised, replaced, faced, { ground, built: areaIndex(raised), street: streetIndex(data) }));
props.add(owner, [0, 0], propLists);

// 길과 보도.
const plane = (x0, z0, x1, z1, color, rough = .92) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color, roughness: rough })); m.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2); m.receiveShadow = true; scene.add(m); };
const far = xs[0] + xs[1] + 200;
plane(-300, -300, far, 0, '#9a968d'); plane(-300, 10, far, 300, '#9a968d'); plane(-300, 0, far, 10, '#4a4b4c', .95);
for (let x = -30; x < far; x += 6) { const m = new THREE.Mesh(new THREE.PlaneGeometry(3, .14).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#d9d4a0' })); m.position.set(x, .02, 5); scene.add(m); }

const target = new THREE.Vector3();
const lighting = mappedLighting(scene, renderer, { around: () => target }, ground);
renderer.shadowMap.autoUpdate = true;
const stub = { light() {} }, camera = new THREE.PerspectiveCamera(60, W / H, .2, 2000);
camera.layers.enable(detailLayer);
let lit;
/** 한 컷: 건물 key, 구도, 빛(day dusk night). 같은 페이지에서 여러 컷을 찍는다. */
function shoot(pick, view, time) {
  if (lit !== time) {
    const profile = regionLight(time, { above: true, ...t6 && { along: side === 'left' ? [1, .25] : [-1, .25] } });
    lighting.apply(time, profile, mats, stub, stub);
    renderer.toneMappingExposure = profile.exposure;
    lit = time;
  }
  const info = placed[pick] ?? placed.A, [bx, bz] = info.item.point;
  const frontSouth = info.row === 0, sign = frontSouth ? 1 : -1, roadZ = frontSouth ? 5.5 : 4.5;
  const eyes = t7 ? { close: [bx, 3.2, 1.0] } : t6 ? { close: [bx, 1.3, -3.55] } : kindsTest ? { far: [bx, 12, 40], close: [bx, 1.65, 12.5], all: [Math.max(xs[0], xs[1]) / 2, 22, 62] } : { close: [bx, 1.65, roadZ + sign * 0], mid: [bx, 1.65, frontSouth ? 9.5 : .5], far: [bx - 12, 14, frontSouth ? 34 : -24], door: [bx, 1.65, frontSouth ? 9 : 1], all: [Math.max(xs[0], xs[1]) / 2, 30, frontSouth ? 70 : -60] };
  camera.position.set(...(eyes[view] ?? eyes.close));
  target.set(t6 ? bx : view === 'all' ? Math.max(xs[0], xs[1]) / 2 : bx, t7 ? 3.2 : t6 ? 1.3 : view === 'far' ? info.item.heightM * .4 : view === 'all' ? 2 : Math.min(5, info.item.heightM * .45), view === 'all' ? 0 : t6 ? -5 : bz);
  camera.lookAt(target);
  camera.fov = t7 ? 50 : t6 ? 46 : view === 'all' ? 46 : view === 'far' ? 40 : view === 'door' ? 66 : 62; camera.updateProjectionMatrix();
  lighting.follow(camera);
  props.update(camera); roofs.update(camera);
  renderer.render(scene, camera); renderer.render(scene, camera);
  shops?.(time === 'night' || time === 'dusk');
  renderer.render(scene, camera);
  const r = renderer.info.render;
  return { b: pick, view, time, mode, calls: r.calls, triangles: r.triangles };
}
window.shoot = shoot;
const bandRect = () => { const [bx] = placed.A.item.point, pts = [[bx - 3, 2.74], [bx + 3, 2.74], [bx - 3, 4.27], [bx + 3, 4.27]].map(([x, y]) => new THREE.Vector3(x, y, -5).project(camera)); const px = pts.map(p => [(p.x + 1) / 2 * W, (1 - p.y) / 2 * H]); return { x0: Math.min(...px.map(p => p[0])), x1: Math.max(...px.map(p => p[0])), y0: Math.min(...px.map(p => p[1])), y1: Math.max(...px.map(p => p[1])) }; };
window.__ready = { ...shoot(pick, view, time), band: t7 ? bandRect() : undefined, counts: shops?.counts, buildings: Object.fromEntries(Object.entries(placed).map(([k, v]) => [k, { id: v.item.id, use: v.item.use, floors: v.item.floors, year: v.item.year, preset: v.item.settings?.facade?.preset, entrance: v.item.settings?.entrance?.type, roof: v.item.settings?.roof?.shape }])), errors: [] };
