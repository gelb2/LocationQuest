// 정본: [기여도 분해](../../design/BATTLE-CANON.md#기여도-분해)
// 유닛과 건물을 뺀 물건이 움직이는 바퀴의 시점마다 드로우콜, 삼각형, 칠하는 화소를 얼마나 쓰는지 종류별로 센다. 아이폰 에어의 그림 크기(1440×663)로 고르고 화소는 가로세로 절반으로 세어 4를 곱한다. 건물과 땅이 가린 화소는 뺀다.
// 실행: node verification/cheat/prop-count.mjs [이름 위도 경도]… [--json=파일]
import { writeFileSync } from 'node:fs';
import * as T from 'three';
import { load, propsAround } from './prop-scene.mjs';

const { chooseSpans } = await load('world-real/part-spans.js'), { makeRoofProps } = await load('world-real/roof-props.js'), { facadeCapacity, makeFacadeProps } = await load('world-real/facade-props.js');
const given = process.argv.slice(2).filter(arg => !arg.startsWith('--')), out = process.argv.find(arg => arg.startsWith('--json='))?.slice(7), places = [];
for (let i = 0; i < given.length; i += 3) places.push([given[i], [Number(given[i + 1]), Number(given[i + 2])]]);
if (!places.length) places.push(['을지로 3가', [37.5663, 126.991]], ['강남 테헤란로', [37.5007, 127.0365]], ['한강공원', [37.5284, 126.9329]], ['이태원', [37.5345, 126.9946]], ['신림동', [37.4842, 126.9297]]);
const wide = 720, high = 332, height = 663, reach = 800, turns = 4, side = height / high;
/** 바퀴의 시점(cheat/parts/route.js). 100m는 멀어지는 길과 다가오는 길의 각이 다르다. */
export const views = [['9m, 각 0.08', 9, .08], ['34m, 각 0.36', 34, .36], ['100m, 각 0.38', 100, .38], ['100m, 각 0.77', 100, .77], ['185m, 각 0.12', 185, .12], ['185m, 각 0.95', 185, .95]];
/** 메시의 이름으로 종류를 가른다. 앞의 줄이 먼저다. */
const table = [
  ['가로등과 신호등', /^(?:Street posts \*|Street lamps|Signal light|Lamp pools)/], ['난간과 울타리', /^(?:Guard fences|Street posts$)/], ['전신주와 전선', /^(?:Utility poles|전선)/], ['소화전, 배전함, 지하철 입구, 벤치', /^Street boxes/], ['표지판', /^Street signs/],
  ['정류장', /^(?:Bus stop|Shelter glass)/], ['담장과 옹벽', /^Street walls/], ['계단과 터널 등 시설 기록', /^(?:Street records|Tunnel|시설)/], ['연석', /^Road kerbs/], ['간판', /^(?:Shop signs|Blade signs|Wall letters)/],
  ['세운 차', /^Car paint/], ['달리는 차', /^Moving|^차/], ['다리', /^(?:Bridge|Rail contacts|Stepping|다리)/], ['고가', /^(?:Viaduct|Rail parapets|고가)/], ['육교', /^Footbridges/], ['철길', /^(?:Rail|Sleepers|철길)/],
  ['풀', /^Close grass/], ['물가의 돌', /^Bank stones/], ['반짝이는 빛(점)', /^사람과 풀/],
  ['옥상 물건', /^(?:Roof props|Impostor roof)/], ['벽 물건', /^Wall props/], ['가게 테두리와 유리, 건물 장식(건물 담당)', /^(?:Shop|Building)/], ['횡단보도와 주차선', /^mat lane|^거리 물건|^세운 차/],
];
const kindOf = mesh => { const named = mesh.name || mesh.material.name || (mesh.isLineSegments ? '전선' : mesh.userData.part); const text = named + (mesh.isInstancedMesh ? ' *' : ''); return table.find(([, test]) => test.test(text))?.[0] ?? '그 밖: ' + text; };

const depth = new Float32Array(wide * high), owner = new Int16Array(wide * high), full = new T.Matrix4(), place = new T.Matrix4(), one = new T.Matrix4(), ball = new T.Sphere(), frustum = new T.Frustum(), starts = new Int32Array(1 << 21), counts = new Int32Array(1 << 21);
const A = [0, 0, 0], B = [0, 0, 0], C = [0, 0, 0];
function spot(to, m, at, v, near) {
  const x = at[v * 3], y = at[v * 3 + 1], z = at[v * 3 + 2], w = m[3] * x + m[7] * y + m[11] * z + m[15];
  if (w < near) return false;
  to[0] = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w + 1) / 2 * wide; to[1] = ((m[1] * x + m[5] * y + m[9] * z + m[13]) / w + 1) / 2 * high; to[2] = (m[2] * x + m[6] * y + m[10] * z + m[14]) / w;
  return true;
}
/** 화소마다 `put(화소, 깊이)`. 화면의 넓이(그림 크기의 화소)를 돌려준다. 앞면이면 양수다. */
function raster(put) {
  const area = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
  if (!area) return 0;
  const x0 = Math.max(0, Math.ceil(Math.min(A[0], B[0], C[0]) - .5)), x1 = Math.min(wide - 1, Math.floor(Math.max(A[0], B[0], C[0]) - .5)), y0 = Math.max(0, Math.ceil(Math.min(A[1], B[1], C[1]) - .5)), y1 = Math.min(high - 1, Math.floor(Math.max(A[1], B[1], C[1]) - .5));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const px = x + .5, py = y + .5, u = ((B[0] - px) * (C[1] - py) - (B[1] - py) * (C[0] - px)) / area, v = ((C[0] - px) * (A[1] - py) - (C[1] - py) * (A[0] - px)) / area, w = 1 - u - v;
    if (u >= 0 && v >= 0 && w >= 0) put(y * wide + x, u * A[2] + v * B[2] + w * C[2]);
  }
  return area / 2 * side * side;
}
const blank = () => ({ calls: 0, triangles: 0, seen: 0, sent: 0, tiny: 0, off: 0, sizes: [0, 0, 0, 0, 0], parts: [0, 0, 0, 0, 0], paint: [0, 0, 0, 0, 0], card: [0, 0, 0, 0, 0], folds: [0, 0, 0, 0, 0] });
const bins = [8, 16, 32, 80], binOf = pixels => { const at = bins.findIndex(most => pixels < most); return at < 0 ? bins.length : at; };

const corner = [0, 0, 0], corners = new Float32Array(3);
/** 모형의 상자를 화면에 비춘 네모의 넓이(그림 크기의 화소). 그림판 한 장이 칠할 화소다. */
function boxPixels({ min, max }, m, near) {
  let x0 = wide, y0 = high, x1 = 0, y1 = 0;
  for (let i = 0; i < 8; i++) {
    corners[0] = i & 1 ? max.x : min.x; corners[1] = i & 2 ? max.y : min.y; corners[2] = i & 4 ? max.z : min.z;
    if (!spot(corner, m, corners, 0, near)) return 0;
    x0 = Math.min(x0, corner[0]); x1 = Math.max(x1, corner[0]); y0 = Math.min(y0, corner[1]); y1 = Math.max(y1, corner[1]);
  }
  return Math.max(0, Math.min(wide, x1) - Math.max(0, x0)) * Math.max(0, Math.min(high, y1) - Math.max(0, y0)) * side * side;
}

/** 한 시점에서 종류마다의 몫. */
function count(tiles, batches, camera, row) {
  depth.fill(1); owner.fill(-1);
  const hide = (pixel, z) => { if (z < depth[pixel]) depth[pixel] = z; }, near = ([x0, z0, x1, z1]) => Math.hypot(Math.max(x0, 0, -x1), Math.max(z0, 0, -z1)) <= reach, scale = height / 2 * camera.projectionMatrix.elements[5];
  full.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(full);
  const solid = ({ arrays: { position, index }, spans }, matrix) => { const m = one.multiplyMatrices(full, matrix).elements.slice(), drawn = chooseSpans(spans, matrix, camera, height, starts, counts, near); for (let i = 0; i < drawn; i++) for (let k = starts[i]; k < starts[i] + counts[i]; k += 3) if (spot(A, m, position, index[k], camera.near) && spot(B, m, position, index[k + 1], camera.near) && spot(C, m, position, index[k + 2], camera.near)) raster(hide); };
  for (const tile of tiles) { place.makeTranslation(tile.x, 0, tile.z); solid(tile.ground, place); for (const house of tile.houses) solid(house, place); }
  const wall = depth.slice(), names = [], tally = kind => { let at = names.indexOf(kind); if (at < 0) { names.push(kind); at = names.length - 1; row[kind] ??= blank(); } return at; };
  function draw(mesh) {
    for (let at = mesh; at; at = at.parent) if (!at.visible) return;
    const { geometry, material } = mesh, { position } = geometry.attributes, index = geometry.index?.array, spans = geometry.userData.spans, lines = mesh.isLineSegments, kind = kindOf(mesh), id = tally(kind), own = row[kind];
    if (!position?.count || mesh.isInstancedMesh && !mesh.count) return;
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    if (mesh.frustumCulled) { if (mesh.isInstancedMesh && !mesh.boundingSphere) mesh.computeBoundingSphere(); ball.copy(mesh.boundingSphere ?? geometry.boundingSphere).applyMatrix4(mesh.matrixWorld); if (!frustum.intersectsSphere(ball)) return; }
    let drawn = 1;
    if (spans) { drawn = chooseSpans(spans, mesh.matrixWorld, camera, height, starts, counts, near); if (!drawn) return; } else { starts[0] = 0; counts[0] = index?.length ?? position.count; }
    own.calls++;
    if (lines || mesh.isPoints) { own.triangles += counts[0] / (lines ? 2 : 1); return; }
    const both = material.side === T.DoubleSide, put = (pixel, z) => { if (z <= wall[pixel]) own.sent++; if (z <= depth[pixel]) { depth[pixel] = z; owner[pixel] = id; } }, nothing = () => {};
    let largest = -1;
    if (mesh.isInstancedMesh && !geometry.boundingBox) geometry.computeBoundingBox();
    for (let i = 0; i < (mesh.isInstancedMesh ? mesh.count : 1); i++) {
      let bin = -1;
      place.copy(mesh.matrixWorld);
      if (mesh.isInstancedMesh) {
        place.multiply(one.fromArray(mesh.instanceMatrix.array, i * 16));
        ball.copy(geometry.boundingSphere).applyMatrix4(place);
        if (!frustum.intersectsSphere(ball)) { own.off++; own.triangles += counts[0] / 3; continue; }
        bin = binOf(2 * ball.radius * scale / Math.max(1, ball.center.distanceTo(camera.position))); largest = Math.max(largest, bin);
        own.sizes[bin]++; own.parts[bin] += counts[0] / 3;
      }
      const before = own.sent, m = one.multiplyMatrices(full, place).elements.slice(), { array: at } = position;
      for (let k = 0; k < drawn; k++) for (let j = starts[k]; j < starts[k] + counts[k]; j += 3) {
        own.triangles++;
        const [a, b, c] = index ? [index[j], index[j + 1], index[j + 2]] : [j, j + 1, j + 2];
        if (!spot(A, m, at, a, camera.near) || !spot(B, m, at, b, camera.near) || !spot(C, m, at, c, camera.near)) continue;
        const front = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0, area = Math.abs(raster(front || both ? put : nothing));
        if (area < 1) own.tiny++;
      }
      if (bin >= 0) { own.paint[bin] += own.sent - before; own.card[bin] += boxPixels(geometry.boundingBox, m, camera.near) / side / side; }
    }
    // 화면에 든 것이 모두 그 크기 아래면 그림판으로 바꿀 때 이 드로우콜이 없어진다. 든 것이 없는 묶음은 첫 칸에 넣는다.
    if (mesh.isInstancedMesh) own.folds[Math.max(0, largest)]++;
  }
  for (const { group } of tiles) group.traverse(mesh => { if (mesh.isMesh || mesh.isLineSegments || mesh.isPoints) draw(mesh); });
  for (const { group } of batches) group.traverse(mesh => { if (mesh.isMesh) draw(mesh); });
  for (const at of owner) if (at >= 0) row[names[at]].seen++;
}

const all = {}, sum = {};
for (const [name, at] of places) {
  const { tiles, floor } = await propsAround(at, { log: text => console.error(text) }), roofs = makeRoofProps(), props = makeFacadeProps(facadeCapacity), tank = new T.Vector3(0, floor, 0), target = new T.Vector3(0, floor + 2, 0);
  for (const tile of tiles) { for (const lists of tile.roofs) roofs.add(tile, [tile.x, tile.z], lists); for (const lists of tile.props) props.add(tile, [tile.x, tile.z], lists); }
  let time = 0;
  for (const [view, distance, tilt] of views) {
    const row = {};
    for (let turn = 0; turn < turns; turn++) {
      const yaw = turn * Math.PI * 2 / turns + .3, camera = new T.PerspectiveCamera(44, 1440 / 663, .5, 9500);
      camera.layers.enableAll(); camera.position.set(Math.sin(yaw) * Math.cos(tilt) * distance, floor + 2 + Math.sin(tilt) * distance, Math.cos(yaw) * Math.cos(tilt) * distance); camera.lookAt(target); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
      time += 5;
      for (const tile of tiles) {
        const local = Object.create(camera, { position: { value: camera.position.clone().sub({ x: tile.x, y: 0, z: tile.z }) }, view: { value: camera } }), move = point => point.clone().sub({ x: tile.x, y: 0, z: tile.z });
        // 모형은 한 번에 하나씩 만들어지고 점묘는 0.25초 걸린다. 다 서고 나서 센다.
        for (let i = 0; i < 60; i++) tile.details.update(local, move(target), move(tank), time + i * .02, local);
        tile.traffic?.update(20, local);
        // 풀은 한 장에 0.8ms씩 나눠 심는다. 다 심을 때까지 돌린다.
        for (let i = 0; i < 200; i++) for (const step of tile.tick) step(20, local);
      }
      // 앞 시점의 단계를 잇지 않고 이 시점에서 바로 정하게 한 번 비운다.
      for (const batch of [roofs, props]) { batch.update(camera, null); batch.update(camera, tank, true); }
      for (const { group } of [roofs, props]) group.updateMatrixWorld(true);
      count(tiles, [roofs, props], camera, row);
    }
    for (const each of Object.values(row)) for (const [key, value] of Object.entries(each)) each[key] = Array.isArray(value) ? value.map(n => n / turns) : value / turns;
    (all[name] ??= {})[view] = row;
    for (const [kind, each] of Object.entries(row)) { const total = (sum[view] ??= {})[kind] ??= blank(); for (const [key, value] of Object.entries(each)) if (Array.isArray(value)) value.forEach((n, i) => { total[key][i] += n / places.length; }); else total[key] += value / places.length; }
  }
  console.error(name, '조각', tiles.map(({ id }) => id).join(' '), Math.round(process.memoryUsage().rss / 1e6) + 'MB');
}
const share = n => (n / wide / high * 100).toFixed(2), whole = n => Math.round(n).toLocaleString();
for (const [view] of views) {
  const rows = Object.entries(sum[view]).sort(([, a], [, b]) => b.triangles - a.triangles), total = rows.reduce((t, [, r]) => { t.calls += r.calls; t.triangles += r.triangles; t.seen += r.seen; t.sent += r.sent; return t; }, blank());
  console.log(`\n### ${view}\n| 종류 | 드로우콜 | 삼각형 | 1화소 못 미치는 삼각형 | 보이는 화소(화면 %) | 칠하는 화소(화면 %) | 화면 밖인데 보낸 개수 | 크기 <8 · 8~16 · 16~32 · 32~80 · 80~ 화소 |\n| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |`);
  for (const [kind, r] of rows) if (r.calls) console.log(`| ${kind} | ${r.calls.toFixed(1)} | ${whole(r.triangles)} | ${r.triangles ? Math.round(r.tiny / r.triangles * 100) + '%' : '-'} | ${share(r.seen)} | ${share(r.sent)} | ${r.off ? whole(r.off) : '-'} | ${r.sizes.some(Boolean) ? r.sizes.map(n => n < 10 ? n.toFixed(1) : whole(n)).join(' · ') : '합친 메시'} |`);
  console.log(`| **합** | ${total.calls.toFixed(1)} | ${whole(total.triangles)} | | ${share(total.seen)} | ${share(total.sent)} | | |`);
}
const upto = (list, most) => list.slice(0, most).reduce((sum, n) => sum + n, 0);
console.log('\n### 인스턴스로 그리는 것을 그림판(삼각형 2)으로 바꾸면\n| 시점 | 종류 | 바꾸는 크기 | 개수 | 줄어드는 드로우콜 | 줄어드는 삼각형 | 지금 칠하는 화소(화면 %) | 그림판이 칠하는 화소(화면 %) |\n| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |');
for (const [view] of views) for (const [kind, r] of Object.entries(sum[view])) for (const [most, name] of [[2, '16화소 아래'], [3, '32화소 아래']]) { const n = upto(r.sizes, most); if (n >= .5) console.log(`| ${view} | ${kind} | ${name} | ${n.toFixed(1)} | ${upto(r.folds, most).toFixed(1)} | ${whole(upto(r.parts, most) - 2 * n)} | ${share(upto(r.paint, most))} | ${share(upto(r.card, most))} |`); }
if (out) writeFileSync(out, JSON.stringify({ views: views.map(([name]) => name), places: all, mean: sum }, null, 1));
