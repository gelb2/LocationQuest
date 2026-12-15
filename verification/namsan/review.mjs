import assert from 'node:assert/strict';

const text = v => typeof v === 'string' && v.trim().length >= 4 && !/^(없음|미확인|해당 없음|N\/A|TODO|PASS)$/i.test(v.trim());
export const views = ['terrain', 'roads', 'forest', 'buildings', 'plaza', 'people', 'shadows', 'light'];
export function review(proof, { digest, pictures, landmarks, image }) {
  assert.equal(proof.scene, digest, '지도·그림 판본 불일치');
  assert.ok(text(proof.reviewer), '실물 대조 담당자 누락');
  const used = new Set();
  function compare(row, id, fields) {
    assert.ok(row && row.pass === true && text(row.observed) && text(row.reference), id + ' 대조 기록 누락');
    assert.ok(Array.isArray(row.camera) && row.camera.length === 7 && row.camera.every(Number.isFinite), id + ' 카메라 누락');
    assert.deepEqual(row.beforeCamera, row.camera, id + ' 전후 구도 다름');
    const local = new Set();
    for (const key of fields) {
      const hash = image(row[key]);
      assert.ok(!local.has(hash) && (key === 'referenceImage' || !used.has(hash)), id + ' 대조 이미지 재사용 ' + key);
      local.add(hash);
      if (key !== 'referenceImage') used.add(hash);
    }
  }
  for (const key of views) compare(proof.views?.[key], key, ['before', 'after', 'plan', 'referenceImage']);
  for (const id of landmarks) compare(proof.models?.[id], id, ['before', 'after', 'referenceImage']);
  for (const [id, p] of pictures) {
    const row = proof.places?.[id];
    assert.equal(row?.picture, p.sha256, id + ' 그림 변경 또는 검토 누락');
    assert.ok(row.subject === p.name && row.visible === true && row.readable === true && row.sourceId?.trim(), id + ' 촬영 대상 불일치');
    assert.deepEqual(row.errors, [], id + ' 실행 오류');
    compare(row, id, ['before', 'after', 'referenceImage']);
  }
  for (const key of ['overview', 'tower']) {
    const runs = proof.mobile?.[key];
    assert.equal(runs?.length, 4, key + ' 전후 교대 측정 두 쌍 필요');
    const previous = runs[0].scene;
    assert.match(previous, /^[0-9a-f]{64}$/);
    assert.notEqual(previous, digest);
    for (const [i, r] of runs.entries()) {
      assert.deepEqual(r.profile, [390, 844, 3, 4]);
      assert.equal(r.scene, i % 2 ? digest : previous);
      for (const [metric, max] of Object.entries({ openMs: 3500, gzipBytes: 2900000, initialP95: 16.7, settledP95: 16.7 })) {
        assert.ok(Number.isFinite(r[metric]) && r[metric] > 0 && (!(i % 2) || r[metric] <= max), key + ' ' + metric);
      }
    }
  }
}
