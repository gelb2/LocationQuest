import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Ray, Triangle, Vector3 } from 'three';
import { airSections } from '../../../src/enemies/factory/air-shapes.js';
import { airBody } from '../../../src/enemies/factory/form.js';
import { marksOf } from '../../../src/enemies/factory/marks.js';
import { layout, paintSkin } from '../../../src/enemies/factory/skin.js';
import { raise } from '../../../src/enemies/factory/skeletons.js';

// 전투기의 겉: 국적 띠, 흡입구 테, 유리 앞끝. 거리는 미터다.
const load = id => JSON.parse(readFileSync(new URL(`../../../src/enemies/units/${id}.json`, import.meta.url)));
const trianglesOf = parts => parts.flatMap(({ geo }) => {
  const p = geo.attributes.position;
  return Array.from({ length: p.count / 3 }, (_, i) => new Triangle(...[0, 1, 2].map(k => new Vector3().fromBufferAttribute(p, i * 3 + k))));
});
/** 적은 덩어리만 세운 동체의 면. */
const shape = (spec, body) => trianglesOf(raise(spec.kind, { ...spec, form: { ...spec.form, bodyRef: undefined, body, details: [], fittings: [], foils: [], cockpits: [], marks: [] } }, 0).parts.filter(p => p.frame === 'body'));

/** 그림판 없이 칠해 표식이 놓이는 자리(화소)와 크기를 받는다. */
function placed(spec, parts, sheet, mark) {
  let at, seen;
  const context = new Proxy({}, {
    get: (held, key) => key in held ? held[key]
      : key === 'translate' ? (x, y) => { at = [x, y]; }
        : key === 'createImageData' || key === 'getImageData' ? (a, b, w = a, h = b) => ({ data: new Uint8ClampedArray(4 * w * h) })
          : () => ({ addColorStop() {} }),
  });
  paintSkin(sheet, parts, spec.paint, [{ ...mark, draw: (_, size) => { seen = [...at, size]; } }], () => ({ getContext: () => context }));
  return seen;
}

test('J-20의 국적 띠는 별 양옆이 옆에서 다 보인다', () => {
  const spec = load('chn-j-20'), { parts, spots } = raise(spec.kind, spec, 0), sheet = layout(parts, 1024);
  const faces = parts.flatMap(part => trianglesOf([part]).map((triangle, t) => ({ triangle, part, t })));
  for (const mark of marksOf(spots, spec).filter(m => m.is === 'emblem' && m.view !== 'top')) {
    const side = mark.view === 'right' ? 1 : -1, zone = sheet.zones.find(z => z.zone === mark.zone && z.view === mark.view);
    const [x, y, drawn] = placed(spec, parts, sheet, mark), size = drawn / sheet.k;
    const z = -side * (zone.lo[0] + (x - zone.at[0]) / sheet.k), middle = zone.hi[1] - (y - zone.at[1]) / sheet.k;
    const ray = new Ray(new Vector3(), new Vector3(-side, 0, 0)), hit = new Vector3(), hidden = [];
    // 띠는 너비가 별 크기의 두 배, 높이가 0.28배다.
    for (let i = -12; i <= 12; i++) for (const j of [-1, 0, 1]) {
      ray.origin.set(side * 20, middle + j * .13 * size, z + i / 12 * .99 * size);
      let near;
      for (const face of faces) if (ray.intersectTriangle(face.triangle.a, face.triangle.b, face.triangle.c, false, hit)) {
        const far = Math.abs(side * 20 - hit.x);
        if (!near || far < near.far) near = { ...face, far };
      }
      const view = near?.part.views?.[near.t];
      if (view?.view !== mark.view || view.zone !== mark.zone) hidden.push([i, j]);
    }
    assert.deepEqual(hidden, [], `${mark.view} z ${z.toFixed(2)}`);
  }
});

for (const id of ['rus-su-57', 'fra-rafale']) test(`${id}의 흡입구 테는 동체 면에 맞닿는다`, () => {
  const spec = load(id), intake = spec.form.fittings.find(f => f.part === 'intake'), [main, , nacelle] = airBody(spec.form);
  const hull = shape(spec, [main]), skin = [...hull, ...shape(spec, [nacelle])];
  const away = new Vector3(.613, .271, .742).normalize(), hit = new Vector3();
  const buried = point => { const ray = new Ray(point, away); return hull.filter(t => ray.intersectTriangle(t.a, t.b, t.c, false, hit)).length % 2 === 1; };
  // 테의 뒤 가장자리는 둘레를 1.03배로 키워 6cm 뒤에 선다.
  const rim = intake.outline.map(([x, y]) => new Vector3(intake.at[0] + x * 1.03, intake.at[1] + y * 1.03, intake.at[2] - .06));
  const gaps = rim.flatMap((a, i) => Array.from({ length: 8 }, (_, j) => a.clone().lerp(rim[(i + 1) % rim.length], j / 8)))
    .map(p => [buried(p) ? 0 : Math.min(...skin.map(t => t.closestPointToPoint(p, hit).distanceTo(p))), p.toArray().map(v => +v.toFixed(2))]);
  const [far, at] = gaps.reduce((a, b) => a[0] > b[0] ? a : b);
  assert.ok(far <= .01, `${far.toFixed(3)}m, ${at}`);
});

test('F-2의 유리 앞끝은 기수 면에 닿는다', () => {
  const spec = load('jpn-f-2'), body = airBody(spec.form), glass = body.find(b => b.frames);
  const nose = shape(spec, body.filter(b => !/glass/i.test(b.mat ?? '')));
  const front = airSections(glass, 0).at(-1).map(p => new Vector3(...p)), top = front.reduce((a, b) => a.y > b.y ? a : b);
  const ray = new Ray(new Vector3(0, 9, top.z - .001), new Vector3(0, -1, 0)), hit = new Vector3();
  const skin = Math.max(...nose.map(t => ray.intersectTriangle(t.a, t.b, t.c, false, hit) ? hit.y : -Infinity));
  assert.ok(top.y - skin <= .02, `턱 ${(top.y - skin).toFixed(3)}m, z ${top.z}`);
});
