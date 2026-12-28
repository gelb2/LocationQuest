// 정본: [새 그래픽을 넣는 조건](../../design/RENDERING-STRATEGY-CANON.md#새-그래픽을-넣는-조건)
// 모형에서 구한 먼 상자(공공건물 정문, 공원 입구, 현충탑, 쉼터, 남산 시설, 다리 난간, 공사장)가 바뀌는 자리에서 모형과 같은 밝기인지 잰다.
// 실제 조각의 시설을 지어 60m 밖의 앞, 뒤, 왼쪽, 오른쪽, 위에서 모형과 상자를 따로 그리고, 칠해진 화소의 평균 밝기(선형광)와 넓이를 견준다. 빛은 셋이다: 고른 빛, 게임의 낮, 게임의 밤.
//   node verification/street-boxes/faces.mjs [--each] [--tiles=-12_-1,…] [--out=폴더]   --out 은 모형(위)과 상자(아래)를 다섯 방향, 세 가지 빛으로 그린 그림을 남긴다
import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { Color, DoubleSide, Matrix4, Mesh, MeshStandardMaterial, PerspectiveCamera, Texture, Vector3 } from 'three';
import { canvas } from './raster.mjs';

const pen = () => new Proxy({}, { set: () => true, get: (_, key) => key === 'measureText' ? text => ({ width: String(text).length * 12, actualBoundingBoxAscent: 10, actualBoundingBoxDescent: 3 }) : key === 'getImageData' || key === 'createImageData' ? (...a) => ({ data: new Uint8ClampedArray((a.at(-2) || 1) * (a.at(-1) || 1) * 4) }) : /^create.*Gradient$|createPattern/.test(String(key)) ? () => ({ addColorStop() {} }) : () => {} });
globalThis.document = { createElement: () => { const page = { width: 0, height: 0, style: {} }; return Object.assign(page, { getContext: () => page.pen ??= Object.assign(pen(), { canvas: page }) }); } };
globalThis.Path2D = class {}; globalThis.location = new URL('http://127.0.0.1/'); globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
const src = new URL('../../game-map/src/', import.meta.url), load = path => import(new URL(path, src)), value = name => process.argv.find(each => each.startsWith(`--${name}=`))?.slice(name.length + 3);
const [{ loadTile, loadTileIndex, tileScene }, { readJson }, { tileGrounds }, { indoors, regionLight }, { streetBoxes }, { partsMaterial }, { Group }] = await Promise.all([...['mapped/load-tiles.js', 'mapped/load-scene.js', 'world-real/tile-grounds.js', 'lighting.js', 'world-real/detail-range/boxes.js', 'world-real/parts.js'].map(load), import('three')]);
const m = Object.assign({}, ...await Promise.all(['civic', 'crossings', 'grounds', 'pocket-parks', 'print-sheet', 'street-rehearsal', 'tile-signs', 'steps', 'street-sites', 'namsan-parks'].map(name => load(`world-real/${name}.js`))));
const base = new URL('../public/cities/seoul/', src).href, options = { fetcher: async url => new Response(await readFile(new URL(url))) }, index = await loadTileIndex(base, options), found = [];
for (const id of value('tiles')?.split(',') ?? ['-7_-3', '-7_-2', '-12_-1', '-12_-2', '-11_-1', '-8_7', '-12_1']) {
  if (!index.tiles[id]) continue;
  const { bytes } = await loadTile(base, index, id, options), data = tileScene(index, id, Object.fromEntries(Object.entries(bytes).map(([key, each]) => [key, readJson(each)]))), { terrainAt, roadAt } = tileGrounds(data), group = new Group();
  if (id === '-12_1') data.manifest.namsanTower = [0, 0];
  const fronts = m.drain(m.civicPlanSteps(data, roadAt, true, [], [], undefined)), grounds = m.drain(m.groundsPlanSteps(data, terrainAt, true, fronts)).concat(id === '-12_1' ? { kind: '기념물', name: '현충탑', point: [0, 0], toRoad: [0, 1], floor: 0 } : []), pockets = m.pocketPlans(data), sheet = new m.PrintSheet();
  const shared = { signs: m.civicPrints(sheet, fronts), places: m.groundsPrints(sheet, grounds, m), pockets: m.pocketPrints(sheet, pockets), bridges: m.crossingPrints(sheet, data) }, prints = m.drain(sheet.materialSteps(true)), near = { ...shared, sheet, parks: m, ...m.streetMaterials(prints, new Texture()) };
  const each = (what, run) => { const from = group.children.length; run(); for (const mesh of group.children.slice(from)) if (mesh.userData.far) found.push({ id, what: typeof what === 'function' ? what(mesh) : what, mesh }); };
  each('공공건물 정문', () => m.assembleCivicFronts(group, fronts, roadAt, { ...near, time: { value: 0 } }));
  for (const [what, wanted] of [['공원 입구', plan => plan.kind === '공원' && !plan.localPark], ['현충탑', plan => plan.kind !== '공원'], ['남산 공원', plan => plan.localPark]]) each(what, () => m.assembleGrounds(group, grounds.map(plan => wanted(plan) ? plan : { ...plan, localPark: true, skip: true }), terrainAt, { ...near, parks: { addPark: (into, plan, ...rest) => plan.skip || m.addPark(into, plan, ...rest) } }));
  each('쉼터', () => m.assemblePocketParks(group, pockets, terrainAt, near));
  each('다리 난간', () => m.assembleCrossings(group, data, near));
  each(mesh => mesh.name === 'Site debris' ? '공사장 잔해' : '공사장', () => m.drain(m.siteSteps(group, data, { ground: terrainAt, land: m.earthMaterial({}), detail: new Texture() })));
}
const folder = value('out'), sharp = folder && createRequire(import.meta.url)('sharp');
if (folder) mkdirSync(folder, { recursive: true });
const wide = 1440, high = 663, page = canvas(wide, high), night = regionLight('night');
const lightOf = ({ sun, sky }) => ({ sun: new Vector3(...sun.position).normalize().toArray(), warm: new Color(sun.color).multiplyScalar(sun.intensity / Math.PI), sky: new Color(sky.color).multiplyScalar(sky.intensity), floor: new Color(sky.ground).multiplyScalar(sky.intensity) });
// '색'은 어느 쪽에서나 같은 빛이라 면의 색만 본다. '낮'과 '밤'은 게임의 해, 달, 하늘, 실내 불빛이다.
const lights = { 색: [{ sun: [0, 1, 0], warm: new Color(0, 0, 0), sky: new Color(1, 1, 1), floor: new Color(1, 1, 1) }, 0, 1.6], 낮: [lightOf(regionLight('day')), 0, .42], 밤: [lightOf(night), indoors(night), .9] };
const camera = new PerspectiveCamera(44, wide / high, .5, 900), paint = partsMaterial('Park piece', undefined, [0, -1000, 0]), rubble = new MeshStandardMaterial({ vertexColors: true, color: new Color(.89, .89, .89), side: DoubleSide }), views = { 앞: [0, .3], 오른쪽: [Math.PI / 2, .3], 뒤: [Math.PI, .3], 왼쪽: [-Math.PI / 2, .3], 위: [.6, 1.2] };
function measure(object, geometry, material, instances, [light, , exposure]) {
  page.clear([0, 0, 0]);
  page.draw([{ object, geometry, material, ranges: [[0, geometry.index?.count ?? geometry.attributes.position.count]], instances }], camera, light, () => 1);
  let count = 0, sum = 0;
  for (let i = 0; i < page.marks.length; i++) if (page.marks[i]) { count++; sum += .2126 * page.color[i * 3] + .7152 * page.color[i * 3 + 1] + .0722 * page.color[i * 3 + 2]; }
  return { count, level: sum / (count || 1), picture: folder && page.finish(exposure) };
}
const rows = new Map(), middle = new Vector3(), one = new Matrix4(), cent = each => `${(each * 100).toFixed(1)}%`;
let slowest = 0, spent = 0;
const known = new Set();
for (const [at, { id, what, mesh }] of found.entries()) {
  const from = performance.now(), geometry = mesh.userData.make?.() ?? mesh.geometry, solids = geometry.userData.solids ?? mesh.userData.far.impostor;
  slowest = Math.max(slowest, performance.now() - from);
  spent += performance.now() - from;
  // 같은 모형이 여러 곳에 서면 한 번만 잰다.
  const same = `${what} ${geometry.attributes.position.count} ${solids?.length}`;
  if (!solids?.length || known.has(same)) continue;
  known.add(same);
  const boxes = streetBoxes('Impostor parkPiece', { room: 512 }), own = boxes.owner(), material = geometry.attributes.finish ? paint : rubble, model = new Mesh(geometry, material);
  own.put(solids, one.elements, 0, [0, 0], undefined, 0, 0); boxes.send();
  geometry.computeBoundingSphere(); middle.copy(geometry.boundingSphere.center);
  const out = {}, pictures = [];
  for (const [sky, light] of Object.entries(lights)) {
    paint.userData.dusk.value = light[1]; boxes.light(sky === '밤' ? night.glow : 0, light[1]);
    for (const [name, [turn, pitch]] of Object.entries(views)) {
      const away = Math.max(60, geometry.boundingSphere.radius * 2.6);
      camera.position.set(middle.x + Math.sin(turn) * Math.cos(pitch) * away, middle.y + Math.sin(pitch) * away, middle.z + Math.cos(turn) * Math.cos(pitch) * away); camera.lookAt(middle); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
      const a = measure(model, geometry, material, 1, light), b = measure(boxes.mesh, boxes.mesh.geometry, boxes.mesh.material, boxes.mesh.count, light);
      out[sky + name] = { level: b.level / a.level - 1, size: b.count / a.count - 1, weight: a.count, sum: a.count * a.level };
      if (folder) for (const each of [a, b]) pictures.push(await sharp(each.picture, { raw: { width: wide, height: high, channels: 3 } }).extract({ left: 420, top: 100, width: 600, height: 463 }).resize(360, 278).png().toBuffer());
    }
  }
  if (process.argv.includes('--each')) for (const sky of Object.keys(lights)) console.log(at, id, what, solids.length, sky, Object.keys(views).map(name => `${name} ${cent(out[sky + name].level)}(${cent(out[sky + name].size)})`).join(' '));
  if (folder) await sharp({ create: { width: 1800, height: 278 * 6, channels: 3, background: '#000' } }).composite(pictures.map((input, i) => ({ input, left: (i >> 1) % 5 * 360, top: (Math.floor(i / 10) * 2 + (i & 1)) * 278 }))).png().toFile(`${folder}/${at}-${what.replaceAll(' ', '_')}-${id}.png`);
  rows.set(what, [...rows.get(what) ?? [], { out, boxes: solids.length }]);
  boxes.dispose();
}
for (const sky of Object.keys(lights)) {
  console.log(`\n${sky}: 화소로 무게를 준 평균(한 곳에서 가장 큰 차이)\n| 종류 | 수 | 상자 | ${Object.keys(views).join(' | ')} |`);
  for (const [what, list] of rows) console.log(`| ${what} | ${list.length} | ${Math.max(...list.map(({ boxes }) => boxes))} | ` + Object.keys(views).map(name => {
    const all = list.map(({ out }) => out[sky + name]), sum = all.reduce((total, each) => total + each.sum, 0);
    return `${cent(all.reduce((total, each) => total + each.level * each.sum, 0) / sum)}(${cent(all.reduce((a, { level: b }) => Math.abs(b) > Math.abs(a) ? b : a, 0))})`;
  }).join(' | ') + ' |');
}
console.log('모형 하나를 짓고 상자를 구하는 가장 긴 시간', slowest.toFixed(1) + 'ms, 모두', spent.toFixed(0) + 'ms');
process.exit(0);
