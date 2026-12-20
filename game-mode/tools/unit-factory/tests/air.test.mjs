import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { airCheck, airLimits, airMinimum } from '../air-check.mjs';
import { raise } from '../../../src/enemies/factory/skeletons.js';

const load = (base, id) => JSON.parse(readFileSync(new URL(base + id + '.json', import.meta.url)));
const units = '../../../src/enemies/units/';
const ids = ['usa-ah-64e', 'gbr-ah-64e', 'kor-kf-21', 'rus-ka-52', 'usa-f-22'];

for (const id of ids) test(`${id}의 외곽선, 치수, 거리 단계와 움직이는 부분`, () => {
  const spec = load(units, id);
  const { features, matched, paint, seen, ...form } = load('../forms/', id);
  assert.deepEqual(spec.form, form);
  assert.ok(features.length >= 8 && features.length <= 12);
  assert.deepEqual(matched, features);
  assert.ok(Object.values(seen).includes('앞') && Object.values(seen).includes('뒤'));

  for (const part of form.body.filter(p => p.is === 'sections')) {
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
  assert.ok(near.some(p => ['airGlass', 'goldGlass'].includes(p.mat)));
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
      assert.ok(has('rotor') && has('chin') && has('gun'));
      assert.equal(has('tail'), Boolean(form.tailRotor));
      assert.equal(has('rotorUpper'), form.rotors.length === 2);
      assert.ok(yard.ports.muzzle > 0);
    } else {
      assert.equal(yard.burners.length, 2);
      assert.equal(yard.bombs.length, 4);
      assert.ok(yard.bombs.every((_, i) => yard.frames['bomb' + i]?.parent === 'body'));
    }
  }
});

test('미국과 영국 AH-64E는 같은 외형과 도장을 쓴다', () => {
  const [us, uk] = ids.slice(0, 2).map(id => load(units, id));
  assert.deepEqual(us.form, uk.form);
  assert.deepEqual(us.paint, uk.paint);
  assert.notEqual(us.country, uk.country);
});
