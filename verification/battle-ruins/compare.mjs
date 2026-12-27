// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { read, output } from './browser.mjs';
import { judge, summary, summarizeDrive } from './drive-table.mjs';
import { driveName } from './drive.mjs';

const fmt = v => typeof v === 'number' ? Number(v.toFixed(4)) : v;
const fields = ['w', 'gpu', 'gap', 'd', 't'];
const times = ['CPU ms', 'GPU ms', '간격 ms', '드로우콜', '삼각형'];
const median = a => {
  a.sort((x, y) => x - y);
  return (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2;
};
function table(name, rows) {
  const text = rows.map(row => row.map(fmt).join('\t')).join('\n') + '\n';
  writeFileSync(join(output, name + '.tsv'), text);
  return text;
}
export function scores(data) {
  assert.equal(data.groups.length, 1);
  const [group] = data.groups;
  assert.equal(group.n, data.n);
  assert.deepEqual(group.missing, []);
  assert.deepEqual(group.extra, []);
  assert.deepEqual(group.errors, []);
  assert.deepEqual(data.still.map(s => s.k), [0, 1, 2, 3, 4, 5]);
  assert.equal(new Set(data.still.map(s => s.seen.yaw)).size, 6);
  assert.ok(data.still.every(s => s.level === data.n && s.rows.length === 160));
  const results = { 정지: summary(data.still.map(s => s.rows), true) };
  if ([40, 128].includes(data.n)) {
    assert.equal(data.result.expected, data.n);
    assert.ok(data.result.timed);
    results.주행 = summarizeDrive(data.result);
  }
  return results;
}

export function report(data) {
  const { place, n, run, side, groups: [{ assets }] } = data;
  const name = driveName(place, run, side, n), stats = scores(data);
  const counts = a => [a.meshes, a.geometry, a.materials];
  console.log(name, '벽 남은 집', assets.houses, '파편', assets.pieces,
    '화면용 메쉬·도형·재질', counts(assets.all), '벽', counts(assets.wall), '바닥', counts(assets.ground));
  const rows = [['상태', '방향 또는 장', '시작 ms', ...times, '행렬 B', '벽 B', '전체 B', '그린 도형', '그린 재질', '벽 호출', '바닥 호출']];
  for (const s of data.still) {
    const total = fields.map(k => s.rows.map(row => row[k]).sort((a, b) => a - b)[s.rows.length >> 1]);
    const { yaw, geometry, materials, wall, ground } = s.seen;
    rows.push(['정지', yaw, '', ...total, '', '', '', geometry, materials, wall, ground]);
  }
  if (data.result) for (const [i, frame] of data.result.frames.entries()) {
    rows.push(['주행', i + 1, frame.ms, ...fields.map(k => frame[k]), frame.matrixBytes, frame.wallBytes, frame.bytes, '', '', '', '']);
  }
  table(name + '-장별', rows);
  for (const [mode, r] of Object.entries(stats)) {
    console.log(name, mode, 'CPU', fmt(r.w), 'GPU', fmt(r.gpu), 'ms, 호출', fmt(r.d), '삼각형', fmt(r.t),
      '16.7ms 초과(간격/CPU/GPU)', [r.gapOver, r.wOver, r.gpuOver], '/', r.frames);
    if (mode === '주행') console.log(name, '행렬 B/장', fmt(r.matrixBytes / r.frames), '전송 장수', r.sent, '행렬 최대 B', r.matrixMax,
      '벽 B/장', fmt(r.wallBytes / r.frames), '전체 B/장', fmt(r.bytes / r.frames));
  }
}

export function compare(place, n, turn) {
  const pairs = [], name = [place, n].join('-');
  const counts = [['차례', '판', '부위', '메쉬', '도형', '재질', '벽이 남은 집', '파편 수']];
  const measurements = [['차례', '판', '상태', '장수', ...times, '간격 초과', 'CPU 초과', 'GPU 초과', '행렬 B/장', '행렬 전송 %', '벽 B/장', '전체 B/장']];
  let previous, first;
  for (let i = 1; i <= 6; i++) {
    const sources = ['a', 'b'].map(side => driveName(place, i, side, n));
    const files = sources.map(read);
    if (!files.every(Boolean)) { assert.notEqual(i, turn); continue; }
    const pair = {};
    for (const [j, data] of files.entries()) {
      const side = j ? 'b' : 'a';
      first ??= data;
      assert.deepEqual([data.run, data.n, data.place, data.side], [i, n, place, side]);
      for (const k of ['eyes', 'selected', 'browser']) assert.deepEqual(data[k], first[k], k);
      for (const k of ['canvas', 'dpr', 'gpu', 'width', 'height']) assert.deepEqual(data.start[k], first.start[k], k);
      assert.ok(!previous || previous < data.utc, '측정 순서 확인 ' + sources[j]);
      previous = data.utc;
      assert.deepEqual(read(sources[j] + '-chrome').left, []);
      const { assets } = data.groups[0];
      for (const part of ['all', 'ground', 'wall', 'shadow']) {
        const m = assets[part];
        counts.push([i, side, part, m.meshes, m.geometry, m.materials, assets.houses, assets.pieces]);
      }
      pair[side] = scores(data);
      for (const [mode, r] of Object.entries(pair[side])) measurements.push([i, side, mode, r.frames, ...fields.map(k => r[k]),
        r.gapOver, r.wOver, r.gpuOver, ...mode === '주행' ? [r.matrixBytes / r.frames, r.sent * 100 / r.frames, r.wallBytes / r.frames, r.bytes / r.frames] : ['', '', '', '']]);
    }
    pairs.push(pair);
  }
  table(name + '-자산', counts);
  table(name + '-회차', measurements);
  const results = [['상태', '짝 수', '측정값', '운영판', '후보', '후−전', '판정']];
  for (const mode of Object.keys(pairs[0].a)) {
    for (const [j, k] of fields.entries()) {
      const [a, b] = ['a', 'b'].map(s => median(pairs.map(p => p[s][mode][k])));
      const label = pairs.length === 6 ? judge(a, b, n) : '잠정';
      results.push([mode, pairs.length, times[j], a, b, b - a, j < 2 ? label : '']);
    }
  }
  console.log(table(name + '-비교', results));
}
