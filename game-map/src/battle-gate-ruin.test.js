// 정본: [지도 전투](../../design/BATTLE-CANON.md)
// 숭례문의 붕괴 모형을 서 있는 가까운 모형과 견준다. 같은 방향에서 정투영한 화소마다 벽·처마·지붕이 남았는지, 색이 가까운지 잰다.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { landmarkRoom, modelParts, cutModel } from './battle/models.js';
import { battleWork } from './battle/work.js';
import { hooks } from './battle/hooks.js';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { groundSampler } from './mapped/spatial.js';
import { checkIndex } from './mapped/tile-index.js';
import { gateRuin } from './world-real/gate-ruin.js';
import { assembleHanok, hanokPlans, hanokPrints } from './world-real/hanok.js';

const root = new URL('../public/cities/seoul/tiles/', import.meta.url);
const index = checkIndex(JSON.parse(readFileSync(new URL('index.json', root))));
const readTile = id => tileScene(index, id, Object.fromEntries(tileLayers.map(name => {
  const [hash] = index.tiles[id].layers[name], stem = new URL(`${id}/${name}-${hash.slice(0, 12)}.json`, root), packed = new URL(stem.href + '.gz');
  return [name, JSON.parse(existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(stem))];
})));

function gate(id, name) {
  const data = readTile(id), floor = groundSampler(data.elevation), plans = hanokPlans(data, floor).filter(plan => plan.name.startsWith(name));
  const sheet = { add: () => [0, 0, 1, 1], quads: () => new THREE.PlaneGeometry() }, group = new THREE.Group();
  assembleHanok(group, plans, floor, { sheet, prints: new THREE.MeshBasicMaterial({ name: 'Print' }), solid: new THREE.MeshStandardMaterial({ name: 'Bus stops' }), boards: hanokPrints(sheet, plans) });
  const near = group.children[0], far = group.getObjectByName('Impostor gate');
  return { plan: plans[0], group, near, far };
}

/** 부품의 삼각형 목록(모형 좌표). */
function triangles({ mesh, ids }) {
  const { position, color } = mesh.geometry.attributes, out = [];
  for (let i = 0; i < ids.length; i += 3) {
    const points = [0, 1, 2].map(k => [0, 1, 2].map(axis => position.array[ids[i + k] * 3 + axis]));
    out.push({ points, color: [0, 1, 2].map(axis => color.array[ids[i] * 3 + axis]) });
  }
  return out;
}

const cell = .08;
const unit = v => { const size = Math.hypot(...v); return v.map(x => x / size); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** `toEye` 쪽에서 본 정투영 그림: 화소마다 가장 가까운 면의 거리, 색, 자리. */
function paint(list, toEye) {
  const d = unit(toEye), right = unit(cross(Math.abs(d[1]) > .99 ? [0, 0, -1] : [0, 1, 0], d)), up = cross(d, right);
  const half = 24, width = Math.ceil(half * 2 / cell), height = width, size = width * height;
  const depth = new Float32Array(size).fill(-Infinity), color = new Float32Array(size * 3), at = new Float32Array(size * 3);
  for (const { points, color: own } of list) {
    const p = points.map(point => [(dot(point, right) + half) / cell, (dot(point, up) + half - 8) / cell, dot(point, d)]);
    const area = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1]);
    if (Math.abs(area) < 1e-9) continue;
    for (let y = Math.max(0, Math.floor(Math.min(p[0][1], p[1][1], p[2][1]))); y <= Math.min(height - 1, Math.ceil(Math.max(p[0][1], p[1][1], p[2][1]))); y++) {
      for (let x = Math.max(0, Math.floor(Math.min(p[0][0], p[1][0], p[2][0]))); x <= Math.min(width - 1, Math.ceil(Math.max(p[0][0], p[1][0], p[2][0]))); x++) {
        const w = [0, 1, 2].map(k => { const a = p[(k + 1) % 3], b = p[(k + 2) % 3]; return ((b[0] - a[0]) * (y + .5 - a[1]) - (b[1] - a[1]) * (x + .5 - a[0])) / area; });
        if (w[0] < 0 || w[1] < 0 || w[2] < 0) continue;
        const z = w[0] * p[0][2] + w[1] * p[1][2] + w[2] * p[2][2], i = y * width + x;
        if (z <= depth[i]) continue;
        depth[i] = z;
        for (let c = 0; c < 3; c++) { color[i * 3 + c] = own[c]; at[i * 3 + c] = w[0] * points[0][c] + w[1] * points[1][c] + w[2] * points[2][c]; }
      }
    }
  }
  return { width, depth, color, at };
}

const tilt = Math.tan(35 * Math.PI / 180), low = Math.tan(-20 * Math.PI / 180);
const views = {
  앞: [0, 0, 1], 뒤: [0, 0, -1], 오른쪽: [1, 0, 0], 왼쪽: [-1, 0, 0], 위: [0, 1, 0],
  '앞 위 35°': [0, tilt, 1], '뒤 위 35°': [0, tilt, -1], '오른쪽 위 35°': [1, tilt, 0], '왼쪽 위 35°': [-1, tilt, 0],
  '앞 아래 20°': [0, low, 1], '뒤 아래 20°': [0, low, -1],
};
const kinds = ['벽', '아래층 처마·지붕', '위층 지붕', '그 밖'];
/** 가까운 모형의 화소가 무엇인지. 성문 몸체(땅 위)와 두 층 지붕을 자리로 가른다. */
function kindOf(plan, [x, y, z]) {
  const top = Math.max(5.2, plan.arch[1] + 1.5), floor = top + 3.3, upperEave = floor + 2.5;
  if (y > .05 && y < top + 1.35 && Math.abs(x) < plan.long + 1.75 && Math.abs(z) < plan.wide + 1.65) return 0;
  if (y > top + 2.2 && y < floor - .9 + 1.6 && (Math.abs(x) > plan.long - .9 || Math.abs(z) > plan.wide - .7)) return 1;
  if (y >= upperEave - .45) return 2;
  return 3;
}
// 화소의 색으로 재질을 가른다. 색은 hanok.js 가 칠한 값이다.
const materials = {
  '돌 앞면': ['#8d877c', '#9a9488', '#7f796f', '#a39c8e', '#87796a', '#928b7c', '#75706a'], '돌 뒤 바탕': ['#6a6358'], '홍예돌': ['#c9c0ad', '#b7ad99', '#cfc7b5'],
  '벽돌 여장': ['#6c6a66', '#787672', '#605e5b', '#84817b', '#c9c3b5'], '기와': ['#3d4144', '#4c5154', '#8f9290'], '처마 밑·서까래': ['#4d2a20', '#2c6a58', '#d9cfa8'], '붉은 기둥·벽': ['#7b2f22'],
};
const paints = Object.entries(materials).flatMap(([name, hexes]) => hexes.map(hex => [name, new THREE.Color(hex).toArray()]));
const materialOf = (r, g, b) => paints.find(([, [x, y, z]]) => Math.abs(x - r) < 2e-3 && Math.abs(y - g) < 2e-3 && Math.abs(z - b) < 2e-3)?.[0];
const srgb = v => v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055;

/** 방향마다 벽·처마·지붕의 화소 수, 빠진 화소 수(비었거나 0.6m 넘게 뒤가 비친다), 0.5m 칸으로 뭉친 색 차이(0~255). */
function compare(plan, reference, candidate) {
  const out = {};
  for (const [name, toEye] of Object.entries(views)) {
    const a = paint(reference, toEye), b = paint(candidate, toEye), total = [0, 0, 0, 0], gone = [0, 0, 0, 0], blocks = new Map();
    let either = 0, one = 0;
    const seen = {}, kept = {};
    for (let i = 0; i < a.depth.length; i++) for (const [image, count] of [[a, seen], [b, kept]]) if (image.depth[i] > -Infinity && image.at[i * 3 + 1] >= 0) {
      const name = materialOf(image.color[i * 3], image.color[i * 3 + 1], image.color[i * 3 + 2]);
      if (name) count[name] = (count[name] ?? 0) + 1;
    }
    for (let i = 0; i < a.depth.length; i++) {
      const has = a.depth[i] > -Infinity, keeps = b.depth[i] > -Infinity, buried = has && a.at[i * 3 + 1] < 0;
      if ((has || keeps) && !buried && !(keeps && !has && b.at[i * 3 + 1] < 0)) { either++; if (has !== keeps) one++; }
      if (!has || buried) continue;
      const kind = kindOf(plan, [a.at[i * 3], a.at[i * 3 + 1], a.at[i * 3 + 2]]);
      total[kind]++;
      if (!keeps || a.depth[i] - b.depth[i] > .6) { gone[kind]++; continue; }
      if (kind === 3) continue;
      const key = kind + ':' + Math.floor(i % a.width / 6) + ':' + Math.floor(i / a.width / 6), sum = blocks.get(key) ?? [0, 0, 0, 0, 0, 0, 0];
      for (let c = 0; c < 3; c++) { sum[c] += a.color[i * 3 + c]; sum[c + 3] += b.color[i * 3 + c]; }
      sum[6]++;
      blocks.set(key, sum);
    }
    let shade = 0, weight = 0;
    for (const sum of blocks.values()) { for (let c = 0; c < 3; c++) shade += Math.abs(srgb(sum[c] / sum[6]) - srgb(sum[c + 3] / sum[6])) * sum[6] * 255 / 3; weight += sum[6]; }
    out[name] = { seen, kept, total, gone, shade: shade / weight, outline: one / either };
  }
  return out;
}
function sum(result) {
  const total = [0, 0, 0, 0], gone = [0, 0, 0, 0];
  for (const view of Object.values(result)) for (let k = 0; k < 4; k++) { total[k] += view.total[k]; gone[k] += view.gone[k]; }
  return { total, gone, lost: total.map((n, k) => gone[k] / n) };
}
function report(t, label, result) {
  const { total, lost } = sum(result);
  t.diagnostic(`${label}: ${kinds.map((kind, k) => `${kind} ${(total[k] * cell * cell).toFixed(0)}㎡ 중 ${(lost[k] * 100).toFixed(2)}% 빠짐`).join(', ')}`);
  const area = (key, name) => Object.values(result).reduce((n, view) => n + (view[key][name] ?? 0), 0) * cell * cell;
  t.diagnostic(`  재질별 보이는 넓이(열한 방향 합, 서 있는 모형 → 붕괴): ${Object.keys(materials).map(name => `${name} ${area('seen', name).toFixed(0)}→${area('kept', name).toFixed(0)}㎡`).join(', ')}`);
  for (const [name, view] of Object.entries(result)) {
    t.diagnostic(`  ${name}: ${view.total.slice(0, 3).map((n, k) => `${kinds[k]} ${(n * cell * cell).toFixed(1)}㎡(-${(view.gone[k] * cell * cell).toFixed(1)})`).join(' ')} 색 차이 ${view.shade.toFixed(1)} 윤곽 차이 ${(view.outline * 100).toFixed(1)}%`);
  }
}

const boundsOf = list => {
  const box = new THREE.Box3(), point = new THREE.Vector3();
  // 사람(키 1.7m 안팎)은 붕괴 모형에 없으므로 2m 위에서 잰다.
  for (const { points } of list) for (const each of points) if (each[1] >= 2) box.expandByPoint(point.set(...each));
  return box;
};

test('숭례문의 붕괴 모형은 삼각형 상한 안에서 벽·처마·지붕이 서 있는 모형과 같다', t => {
  const { plan, group, near, far } = gate('-13_-1', '숭례문');
  near.geometry = near.userData.make();
  const whole = { mesh: near, ids: near.geometry.index.array };
  // 따로 만든 모형이 없던 때의 방식: 서 있는 모형에서 큰 삼각형부터 남긴다.
  const { collapse } = near.userData;
  for (const mesh of group.children) mesh.userData.collapse = undefined;
  near.userData.make = undefined;
  const [before] = modelParts(holder(plan, group), () => 0);
  for (const mesh of group.children) mesh.userData.collapse = collapse;
  const [after] = modelParts(holder(plan, group), () => 0);
  const full = triangles(whole), old = triangles(before), made = triangles(after);
  const was = compare(plan, full, old), now = compare(plan, full, made);
  t.diagnostic(`삼각형: 서 있는 모형 ${full.length}, 전 ${old.length}, 후 ${made.length}`);
  report(t, '전', was);
  report(t, '후', now);
  const { attributes } = after.mesh.geometry, bytes = Object.values(attributes).reduce((n, { array }) => n + array.byteLength, after.ids.byteLength);
  t.diagnostic(`붕괴 모형이 늘리는 메모리: ${bytes} 바이트`);
  const outer = boundsOf(full), own = boundsOf(made);
  t.diagnostic(`외곽 상자(m): 서 있는 모형 ${[outer.min.toArray(), outer.max.toArray()].map(v => v.map(x => x.toFixed(2)))} / 붕괴 모형 ${[own.min.toArray(), own.max.toArray()].map(v => v.map(x => x.toFixed(2)))}`);
  assert.ok(made.length * 3 <= landmarkRoom, `삼각형 ${made.length}`);
  const { lost } = sum(now);
  assert.ok(lost[0] <= .02, `빠진 벽 ${lost[0]}`);
  assert.ok(lost[1] <= .02, `빠진 아래층 처마 ${lost[1]}`);
  assert.ok(lost[2] <= .03, `빠진 위층 지붕 ${lost[2]}`);
  for (const [name, view] of Object.entries(now)) {
    // 위에서는 벽이 모로 서서 돌의 옆 모서리 몇 cm 만 벽으로 잡힌다. 방향 합계로만 본다.
    if (name !== '위') assert.ok(view.gone[0] <= view.total[0] * .02, `${name} 빠진 벽 ${view.gone[0] / view.total[0]}`);
    assert.ok(view.shade < 14, `${name} 색 차이 ${view.shade}`);
  }
  for (const side of ['min', 'max']) assert.ok(Math.abs(outer[side].y - own[side].y) < .3, `${side}.y ${outer[side].y} ${own[side].y}`);
  for (const axis of ['x', 'z']) assert.ok(Math.abs(own.min[axis] - outer.min[axis]) < .3 && Math.abs(outer.max[axis] - own.max[axis]) < .3, axis);
  assert.ok(Math.abs(after.top - before.top) < .05, `꼭대기 ${after.top} ${before.top}`);
});

/** 모형의 부품을 묻는 건물 기록. */
function holder(plan, group) {
  return { tile: { group, offset: [0, 0], owned: new Map() }, item: { id: plan.id, baseY: plan.floor }, x: plan.point[0], z: plan.point[1], baseY: plan.floor };
}

test('붕괴 모형은 조각을 세울 때 한 번 만들고 난수 차례를 쓰지 않으며 작업 자리에 그대로 담긴다', () => {
  const first = gate('-13_-1', '숭례문'), random = Math.random;
  let calls = 0;
  Math.random = () => { calls++; return random(); };
  try {
    // 지도가 조각을 세울 때 부르는 자리.
    for (const mesh of first.group.children) mesh.userData.collapse(gateRuin);
  } finally { Math.random = random; }
  assert.ok(calls === 0, `난수 ${calls}번`);
  const again = gate('-13_-1', '숭례문');
  hooks.landmark(again.group);
  const part = first.near.userData.collapse(gateRuin);
  assert.ok(part === again.near.userData.collapse(gateRuin) && part === again.far.userData.collapse(gateRuin), '조각을 다시 지으며 새로 만들었다');
  const [own] = modelParts(holder(again.plan, again.group), () => 0);
  assert.ok(own === part && part.ids.length <= landmarkRoom);
  const work = battleWork(), mark = work.mark(), soup = cutModel(part, [0, 0, 0], work);
  assert.ok(soup.count === part.ids.length);
  for (const name of ['position', 'normal', 'color', 'finish']) assert.ok(soup[name].subarray(soup.first * 3, (soup.first + soup.count) * 3).every(Number.isFinite), name);
  work.rewind(mark);
});

for (const [id, name] of [['-13_-2', '광화문'], ['-10_-2', '흥인지문']]) test(`${name}은 자기 모형에서 잘라 무너진다`, () => {
  const { group } = gate(id, name);
  assert.ok(group.children.every(mesh => !mesh.userData.collapse));
});

test('붕괴 모형은 지금 선 조각의 재질을 쓰고, 조각이 해제한 재질을 붙들지 않는다', () => {
  const first = gate('-13_-1', '숭례문'), before = first.near.userData.collapse(gateRuin).material;
  const again = gate('-13_-1', '숭례문'), part = again.near.userData.collapse(gateRuin);
  assert.ok(before && part.material === again.near.material && part.mesh.material === part.material);
  assert.notEqual(part.material, before);
  before.dispose();
  assert.equal(part.material, again.near.material);
  part.material.dispose();
  assert.ok(!part.material && !part.mesh.material, '해제한 재질을 붙들고 있다');
  assert.equal(again.near.userData.collapse(gateRuin), part);
  assert.equal(part.material, again.near.material);
});
