import assert from 'node:assert/strict';
import expected from './arrivals.json' with { type: 'json' };

export function checkCoverage(arrivals) {
  assert.deepEqual([...arrivals.keys()].sort(), Object.keys(expected).sort(), '남산 중심부 촬영 지점 변경');
  const hashes = Object.values(expected).map(row => row[0]);
  assert.ok(hashes.length >= 55 && new Set(hashes).size === hashes.length, '남산 장소 그림 누락 또는 중복');
}

export function checkArrival(key, picture, subject, shots) {
  const { sha256, latitude, longitude, name, kind } = picture;
  const number = subject.number ?? null;
  const matches = shots.filter(s => s.name === subject.name && (s.number ?? null) === number);
  assert.equal(matches.length, 1, key + ' 모델 위치의 촬영 기록 누락 또는 중복');
  assert.deepEqual([sha256, latitude, longitude, name, kind, subject.name, subject.kind, number, matches[0].kind],
    expected[key], key + ' 등록 그림·미션·촬영 대상 연결 변경');
}

// game-map/tools/capture.mjs stills writes the actual nearShot selection.
export function checkCaptured(rows) {
  const files = new Map(Object.keys(expected).map(id => ['seoul-' + id.replace(/\W/g, '-') + '.webp', id]));
  const seen = new Set();
  for (const { picture, name, kind, subject, errors } of rows) {
    const id = files.get(picture);
    if (!id) continue;
    assert.ok(!seen.has(id), id + ' 촬영 중복');
    seen.add(id);
    assert.deepEqual(errors, [], id + ' 촬영 중 오류');
    assert.ok(subject, id + ' 촬영 대상 누락');
    assert.deepEqual([name, kind, subject.name, subject.kind, subject.number ?? null],
      expected[id].slice(3, 8), id + ' 실행 화면 촬영 대상 변경');
  }
  checkCoverage(seen);
  return seen.size;
}
