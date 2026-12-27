// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
// 검사판이 실제로 남긴 벽과 외벽 파편의 재질을 대조한다. 모양과 배치의 해시는 계측 구간 밖에서 구한다.
import assert from 'node:assert/strict';

export const sequence = ['old', 'now', 'now', 'old'];
export const surfaceAt = turn => sequence[(turn - 1) % sequence.length];

export async function surfaces() {
  const shapes = [], rows = [];
  for (const b of window.__fell.slice(0, 40)) {
    const { cuts, scraps } = b.rubbleMesh.userData, { old, previous, style, actual, now, used, shard, wallMat } = b.__surface;
    const walls = cuts.map(m => {
      const g = m.geometry, count = g.drawRange.count;
      return ['position', 'normal', 'uv', 'rim', 'skin', 'tint', 'trim'].map(k => {
        const a = g.attributes[k];
        return [...a.array.subarray(0, count * a.itemSize)];
      });
    });
    const pieces = scraps.filter(slot => slot?.set?.geometry?.attributes?.rim);
    const ground = scraps.map(s => s ? [...s.matrix] : null);
    shapes.push([b.key, walls, ground]);
    rows.push({ key: b.key, old, previous, style, actual, now, used, walls: cuts.length, pieces: pieces.length,
      correct: cuts.every(m => m.material === wallMat) && pieces.every(s => s.set.material === shard) });
  }
  const bytes = new TextEncoder().encode(JSON.stringify(shapes));
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join('');
  return { rows, hash };
}

export function validate(data, side) {
  const old = side === 'old';
  assert.equal(data.rows.length, 40);
  assert.equal(new Set(data.rows.map(r => r.key)).size, 40);
  assert.match(data.hash, /^[a-f0-9]{64}$/);
  for (const r of data.rows) {
    assert.equal(r.old, old);
    assert.equal(r.actual, old ? r.previous : Math.min(12, r.style));
    assert.equal(r.used, old ? r.previous : r.now);
    assert.ok(r.used >= 0 && r.actual >= 0 && r.now >= 0);
    assert.ok(r.correct, r.key);
  }
  const wall = data.rows.filter(r => r.walls && r.previous !== Math.min(12, r.style)).length;
  const shard = data.rows.filter(r => r.pieces && r.previous !== r.now).length;
  assert.ok(wall > 0 && shard > 0, '벽과 바닥 파편에 서로 다른 재질이 들어갔는지 검사한다');
  return { wall, shard };
}
