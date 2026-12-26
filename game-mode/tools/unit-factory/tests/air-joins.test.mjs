import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Ray, Triangle, Vector3 } from 'three';
import { airSections } from '../../../src/enemies/factory/air-shapes.js';
import { airBody } from '../../../src/enemies/factory/form.js';
import { raise } from '../../../src/enemies/factory/skeletons.js';

// 3면도에 맞춘 헬기와 전투기의 이음매. 거리는 미터다.
const GLASS_GAP = .04, CLEAR = .02;
const load = id => JSON.parse(readFileSync(new URL(`../../../src/enemies/units/${id}.json`, import.meta.url)));
const ids = ['usa-ah-64e', 'gbr-ah-64e', 'kor-lah', 'jpn-ah-1s', 'fra-tiger-had', 'ger-tiger-uht'];
const jets = ['usa-f-22', 'chn-j-20', 'fra-rafale', 'rus-su-57', 'gbr-typhoon', 'ger-tornado-ids', 'kor-kf-21', 'jpn-f-2'];
const isGlass = part => /glass/i.test(part.mat ?? '');

/** 유리를 뺀 동체 덩어리마다의 면. */
function hullParts(spec, tier) {
  const made = raise(spec.kind, { ...spec, form: { ...spec.form, bodyRef: undefined, details: [], fittings: [], foils: [], cockpits: [], marks: [],
    body: airBody(spec.form).filter(part => !isGlass(part)) } }, tier);
  return made.parts.filter(p => p.frame === 'body').map(({ geo }) => {
    const p = geo.attributes.position;
    return Array.from({ length: p.count / 3 }, (_, i) => new Triangle(...[0, 1, 2].map(k => new Vector3().fromBufferAttribute(p, i * 3 + k))));
  });
}
const away = new Vector3(.613, .271, .742).normalize(), hit = new Vector3();
const inside = (triangles, point) => { const ray = new Ray(point, away); return triangles.filter(t => ray.intersectTriangle(t.a, t.b, t.c, false, hit)).length % 2 === 1; };
/** 동체 속에 묻힌 점은 0, 밖의 점은 가장 가까운 동체 면까지의 거리. */
const gapTo = (parts, point) => parts.some(part => inside(part, point)) ? 0
  : Math.min(...parts.flat().map(t => t.closestPointToPoint(point, hit).distanceTo(point)));

/** 유리 아랫단의 양쪽 모서리와 뒤 끝단을 촘촘히 짚은 점. */
function glassRim(glass, tier) {
  const rows = airSections(glass, tier).map(row => row.map(p => new Vector3(...p)));
  const low = rows.map(row => { return [...row].sort((a, b) => a.y - b.y).slice(0, 2).sort((a, b) => a.x - b.x); });
  const points = [];
  const walk = (a, b) => { for (let i = 0; i <= 6; i++) points.push(a.clone().lerp(b, i / 6)); };
  for (let i = 1; i < low.length; i++) for (const s of [0, 1]) walk(low[i - 1][s], low[i][s]);
  const rear = rows.reduce((a, b) => a[0].z < b[0].z ? a : b);
  rear.forEach((p, i) => walk(p, rear[(i + 1) % rear.length]));
  return points;
}

for (const [list, tiers] of [[ids, [0, 1, 2]], [jets, [0]]]) for (const id of list) for (const tier of tiers) test(`${id}의 유리 아랫단과 뒤 끝단이 동체에 붙는다(거리 단계 ${tier})`, () => {
  const spec = load(id), hull = hullParts(spec, tier);
  for (const glass of airBody(spec.form).filter(isGlass)) {
    const gaps = glassRim(glass, tier).map(p => [gapTo(hull, p), p.toArray().map(v => +v.toFixed(2))]);
    const [far, at] = gaps.reduce((a, b) => a[0] > b[0] ? a : b);
    assert.ok(far <= GLASS_GAP, `${far.toFixed(3)}m, ${at}`);
  }
});

test('AH-1S의 스키드 다리 끝이 받침에 들어간다', () => {
  const { details, ground } = load('jpn-ah-1s').form;
  const pads = details.filter(p => p.is === 'box' && p.two && Math.abs(p.at[1] - ground) < .3);
  const legs = details.filter(p => ['rod', 'cable'].includes(p.is) && p.two)
    .map(p => p.is === 'rod' ? [p.from, p.end] : [p.line[0], p.line.at(-1)])
    .filter(([top, foot]) => top[1] - foot[1] > .3 && foot[1] - ground < .4);
  assert.equal(pads.length, 2);
  assert.ok(legs.length >= 2);
  for (const [, foot] of legs) {
    const far = Math.min(...pads.map(({ at, size }) => Math.hypot(...foot.map((v, i) => Math.max(0, Math.abs(v - at[i]) - size[i] / 2)))));
    assert.ok(far <= CLEAR, `${far.toFixed(3)}m, ${foot}`);
  }
});
