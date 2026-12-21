// 정본: [명소 잇기](../../../../../design/landmarks/CHEONGNYANGNI-CANON.md#명소-잇기)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkModels, comparisonProof, fileStamp, approvedRows, reportPath, stamp, verifyPhoto } from '../proof.mjs';
import { writeJson } from '../lib.mjs';

const fixture = t => {
  const root = mkdtempSync(join(tmpdir(), 'lq-looks-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const folder = join(root, 'place');
  mkdirSync(folder);
  // Small byte fixtures for hash changes, not visual evidence.
  const [file, render, pair] = ['photo.jpg', 'render.jpg', 'pair.jpg'].map((name, i) => {
    const path = join(folder, name);
    writeFileSync(path, Buffer.from([255, 216, i, 255, 217]));
    return path;
  });
  const unit = { id: 'place', key: 'building', tile: '1_1', floors: 3, made: { building: { ring: [[1, 2], [2, 5]] } } };
  const model = { building: 'building', landmark: 'place', ops: [{ value: 1 }] };
  writeJson(join(folder, 'meta.json'), { id: 'place', photos: [{ file: 'photo.jpg', source: 'fixture', path: 'test' }] });
  const ref = { kind: '그 건물 사진', file };
  const verdicts = [{ item: 'wallColor', ok: true }];
  const proof = comparisonProof(unit, ref, model, render, pair, verdicts, ['wallColor'], root);
  const record = { id: 'place', key: 'building', photos: [{ same: 'yes', exterior: true, file: 'photo.jpg' }],
    compare: { proof, verdicts, ref: ref.kind } };
  const check = () => verifyPhoto(unit, record, model, root);
  assert.equal(check(), null);
  return { unit, model, root, file, render, pair, record, check };
};
for (const [label, change] of [
  ['타 건물', f => { f.record.key = 'else'; }],
  ['다른 외곽', f => { f.unit.made.building.ring[0][0]++; }],
  ['미대조', f => { f.record.compare.verdicts = []; }],
  ['불일치', f => { f.record.compare.verdicts[0].ok = false; }],
  ['일부 응답', f => { f.record.compare.proof.only.push('window'); }],
  ['구형 해시 없음', f => { delete f.record.compare.proof; }],
  ['의심', f => { f.record.suspect = true; }],
  ['실내 사진', f => { f.record.photos[0].exterior = false; }],
  ['다른 모형', f => { f.model.ops[0].value++; }],
  ['사진 교체', f => writeFileSync(f.file, 'x')],
  ['출처 변경', f => writeJson(join(f.root, 'place/meta.json'), { id: 'place', photos: [] })],
  ['모형 그림 교체', f => writeFileSync(f.render, 'x')],
  ['대조 그림 교체', f => writeFileSync(f.pair, 'x')],
]) test(label + '는 거부한다', t => { const f = fixture(t); change(f); assert.ok(f.check()); });

test('부분 판정·변경 후 재발행·중복 모형 거부', t => {
  const { root, file, model } = fixture(t);
  const certificate = { v: 1, zone: 'test', status: 'passed', partial: false, expected: 1, lost: [], total: 1, guided: [],
    files: { [file]: fileStamp(file) }, rows: [{ status: 'passed', ids: ['place'], reasons: [], key: model.building, model: stamp(model) }] };
  const store = () => writeJson(reportPath('test', root), { ...certificate, digest: stamp(certificate) });
  store();
  const accepted = structuredClone(certificate);
  const replay = () => {
    const body = { ...accepted, files: { [file]: fileStamp(file) } };
    return { ...body, digest: stamp(body) };
  };
  const load = () => approvedRows('test', replay, root);
  checkModels(load(), [model]);
  assert.throws(() => checkModels(load(), [model, model]));
  assert.throws(() => checkModels(load(), []));
  assert.throws(() => checkModels(load(), [{ ...model, ops: [] }]));
  certificate.partial = true;
  store();
  assert.throws(load);
  certificate.partial = false;
  certificate.files = {};
  store();
  assert.throws(load);
  certificate.files = accepted.files;
  certificate.rows[0].model = stamp({ altered: true });
  store();
  assert.throws(load);
  certificate.rows[0].model = stamp(model);
  store();
  checkModels(load(), [model]);
  writeFileSync(file, 'x');
  assert.throws(load);
});
