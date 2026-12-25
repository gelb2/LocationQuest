import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { airCheck, airLimits, airMinimum } from '../air-check.mjs';
import { airBody } from '../../../src/enemies/factory/form.js';
import { airSections } from '../../../src/enemies/factory/air-shapes.js';
import { raise } from '../../../src/enemies/factory/skeletons.js';

const load = (base, id) => JSON.parse(readFileSync(new URL(base + id + '.json', import.meta.url)));
const units = '../../../src/enemies/units/';
const ids = [
  'usa-ah-64e', 'gbr-ah-64e', 'kor-kf-21', 'rus-ka-52', 'usa-f-22',
  'kor-lah', 'jpn-ah-1s', 'chn-z-10', 'fra-tiger-had', 'ger-tiger-uht',
  'jpn-f-2', 'chn-j-20', 'rus-su-57', 'gbr-typhoon', 'fra-rafale', 'ger-tornado-ids',
];

for (const id of ids) test(`${id}의 외곽선, 치수, 거리 단계와 움직이는 부분`, () => {
  const spec = load(units, id);
  const { features, matched, paint, seen, plan, ...form } = load('../forms/', id);
  assert.deepEqual(spec.form, form);
  assert.ok(features.length >= 8 && features.length <= 12);
  assert.deepEqual(matched, features);
  assert.ok(Object.values(seen).includes('앞') && Object.values(seen).includes('뒤'));

  for (const part of airBody(form).filter(p => p.is === 'sections')) {
    const n = part.sections[0].outline.length;
    assert.ok(n >= 8 && n <= 16);
    assert.ok(part.sections.every(s => s.outline.length === n));
  }
  const tiers = [0, 1, 2].map(tier => raise(spec.kind, spec, tier));
  const { gaps, triangles } = airCheck(spec, tiers);
  assert.ok(Object.values(gaps).every(gap => gap <= .03), JSON.stringify(gaps));
  assert.ok(triangles[0] >= airMinimum[spec.kind], triangles.join(', '));
  assert.ok(triangles.every((n, i) => n <= airLimits[spec.kind][i]), triangles.join(', '));
  assert.ok(form.foils.every(foil => foil.profile));
  const near = tiers[0].parts;
  assert.ok(near.some(p => ['airGlass', 'goldGlass', 'tintedAirGlass'].includes(p.mat)));
  for (const mat of ['seat', 'screen', 'ductWall', 'fastener']) {
    assert.ok(near.some(p => p.mat === mat), mat);
    assert.ok(!tiers[2].parts.some(p => p.mat === mat), mat);
  }
  assert.ok(triangles[0] >= triangles[1] && triangles[1] > triangles[2]);
  for (const yard of tiers) {
    for (const { geo, frame } of yard.parts) {
      assert.ok(yard.frames[frame]);
      assert.ok(geo.attributes.position.array.every(Number.isFinite));
      assert.ok(geo.attributes.normal.array.every(Number.isFinite));
    }
    if (spec.kind === 'heli') {
      const has = name => yard.parts.some(p => p.frame === name);
      assert.ok(has('rotor'));
      assert.equal(has('chin') && has('gun') && yard.ports.muzzle > 0, Boolean(form.chin));
      assert.equal(has('tail'), Boolean(form.tailRotor));
      assert.equal(has('rotorUpper'), form.rotors.length === 2);
    } else {
      assert.equal(yard.burners.length, id === 'jpn-f-2' ? 1 : 2);
      assert.equal(yard.bombs.length, 4);
      assert.ok(yard.bombs.every((_, i) => yard.frames['bomb' + i]?.parent === 'body'));
      const hinged = form.foils.filter(foil => foil.hinge !== undefined);
      assert.equal(yard.leadingEdges?.length ?? 0, hinged.length);
      assert.ok((yard.leadingEdges ?? []).every(frame => yard.frames[frame].parent === 'body' && yard.parts.some(part => part.frame === frame)));
    }
  }
});

test('타이거의 공용 동체와 형식별 장비', () => {
  const [had, uht] = ['fra-tiger-had', 'ger-tiger-uht'].map(id => load(units, id).form);
  assert.equal(airBody(had), airBody(uht));
  assert.deepEqual(had.foils, uht.foils);
  assert.deepEqual(had.rotors, uht.rotors);
  assert.ok(had.chin && !uht.chin);
  const sight = form => form.fittings.find(f => f.part === 'sensor' && f.at[1] > 0);
  assert.ok(sight(had).at[1] < had.rotors[0].at[1]);
  assert.ok(sight(uht).at[1] > uht.rotors[0].at[1]);
});

test('LAH의 꼬리 로터와 코브라의 주 로터', () => {
  const [lah, cobra] = ['kor-lah', 'jpn-ah-1s'].map(id => load(units, id).form);
  assert.ok(lah.tailRotor.ducted);
  assert.equal(lah.cockpits[0].at[2], lah.cockpits[1].at[2]);
  assert.equal(cobra.rotors[0].blades, 2);
  assert.ok(cobra.cockpits[0].at[2] < cobra.cockpits[1].at[2]);
});

test('미국과 영국 AH-64E는 같은 외형과 도장을 쓴다', () => {
  const [us, uk] = ids.slice(0, 2).map(id => load(units, id));
  assert.deepEqual(us.form, uk.form);
  assert.deepEqual(us.paint, uk.paint);
  assert.notEqual(us.country, uk.country);
});

// 외곽선 오차는 위·옆·아래 끝점만 본다. 그 사이가 납작하면 앞에서 별처럼 보인다. 채운 정도는 원이 .79, 마름모가 .5다.
for (const id of ['jpn-f-2', 'gbr-typhoon', 'fra-rafale', 'ger-tornado-ids']) test(`${id}의 코 단면은 둥글다`, () => {
  const parts = load(units, id).form.body.filter(b => b.is === 'sections' && !b.two && !/glass/i.test(b.mat ?? ''));
  const tip = Math.max(...parts.flatMap(b => b.sections.map(s => s.z)));
  const nose = parts.flatMap(({ soften, sections }) => sections.filter(s => tip - s.z > .2 && tip - s.z < 2.4).map(s => ({ soften, s })));
  assert.ok(nose.length >= 2);
  for (const { soften, s } of nose) {
    const ring = airSections({ soften, axial: 1, sections: [s, { ...s, z: s.z + 1 }] }, 0)[0], [xs, ys] = [0, 1].map(k => ring.map(p => p[k]));
    const area = Math.abs(ring.reduce((sum, [x, y], i) => { const [u, v] = ring[(i + 1) % ring.length]; return sum + x * v - u * y; }, 0)) / 2;
    const filled = area / (Math.max(...xs) - Math.min(...xs)) / (Math.max(...ys) - Math.min(...ys));
    assert.ok(filled > .7, `z ${s.z}: ${filled.toFixed(2)}`);
  }
});
