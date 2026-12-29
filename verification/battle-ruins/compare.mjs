// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { read, output, spots } from './browser.mjs';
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

// 같은 회차의 두 판을 검사한다. 재는 중에는 아직 끝나지 않은 다른 회차를 건너뛴다.
function paired(place, n, load, { turn, record, inspect } = {}) {
  const pairs = [];
  let previous, first;
  for (let i = 1; i <= 6; i++) {
    const sources = ['a', 'b'].map(side => driveName(place, i, side, n));
    const files = sources.map(name => load(name));
    if (!files.every(Boolean)) { assert.notEqual(i, turn); continue; }
    const pair = {};
    for (const [j, data] of files.entries()) {
      const side = j ? 'b' : 'a';
      inspect?.(data, sources[j]);
      first ??= data;
      assert.deepEqual([data.run, data.n, data.place, data.side], [i, n, place, side], sources[j] + ' 회차·채수·동네·판');
      for (const k of ['eyes', 'selected', 'browser']) assert.deepEqual(data[k], first[k], sources[j] + ' ' + k);
      for (const k of ['canvas', 'dpr', 'gpu', 'width', 'height']) assert.deepEqual(data.start[k], first.start[k], sources[j] + ' ' + k);
      assert.ok(!previous || previous < data.utc, '측정 순서 확인 ' + sources[j]);
      previous = data.utc;
      assert.deepEqual(load(sources[j] + '-chrome').left, [], 'Chrome 종료 ' + sources[j]);
      try { pair[side] = scores(data); }
      catch (error) { throw Error(sources[j] + ' 측정값 확인 ' + error.message, { cause: error }); }
      record?.(data, pair[side]);
    }
    pairs.push(pair);
  }
  return pairs;
}

function differences(pairs, n) {
  const results = [];
  for (const mode of Object.keys(pairs[0].a)) {
    for (const [j, k] of fields.entries()) {
      const [a, b] = ['a', 'b'].map(s => median(pairs.map(p => p[s][mode][k])));
      const label = pairs.length === 6 ? judge(a, b, n) : '잠정';
      results.push([mode, pairs.length, times[j], a, b, b - a, j < 2 ? label : '']);
    }
  }
  return results;
}

export function compare(place, n, turn) {
  const name = [place, n].join('-');
  const counts = [['차례', '판', '부위', '메쉬', '도형', '재질', '벽이 남은 집', '파편 수']];
  const measurements = [['차례', '판', '상태', '장수', ...times, '간격 초과', 'CPU 초과', 'GPU 초과', '행렬 B/장', '행렬 전송 %', '벽 B/장', '전체 B/장']];
  function record(data, stats) {
    const { run: i, side } = data;
    const { assets } = data.groups[0];
    for (const part of ['all', 'ground', 'wall', 'shadow']) {
      const m = assets[part];
      counts.push([i, side, part, m.meshes, m.geometry, m.materials, assets.houses, assets.pieces]);
    }
    for (const [mode, r] of Object.entries(stats)) measurements.push([i, side, mode, r.frames, ...fields.map(k => r[k]),
      r.gapOver, r.wOver, r.gpuOver, ...mode === '주행' ? [r.matrixBytes / r.frames, r.sent * 100 / r.frames, r.wallBytes / r.frames, r.bytes / r.frames] : ['', '', '', '']]);
  }
  const pairs = paired(place, n, read, { turn, record });
  table(name + '-자산', counts);
  table(name + '-회차', measurements);
  const header = ['상태', '짝 수', '측정값', '운영판', '후보', '후−전', '판정'];
  console.log(table(name + '-비교', [header, ...differences(pairs, n)]));
}

/** 배포 전 수동 검사. TSV의 반올림한 시간 대신 같은 원자료에서 여섯 쌍의 값을 다시 구한다. */
export function reviewRuins(load, { startedAt, endedAt }) {
  const results = [], began = Date.parse(startedAt), ended = Date.parse(endedAt);
  function required(name) {
    const value = load(name);
    assert.ok(value, '원자료 누락 ' + name);
    return value;
  }
  for (const place of Object.keys(spots)) {
    const base = required('자리-' + place), houses = required('자리-' + place + '-건물');
    assert.ok(houses.length === 128 && new Set(houses.map(h => h.key)).size === 128 && houses.every(h => h.key), place + ' 건물 목록');
    let firstEyes;
    const inspect = ({ utc, phone, start, browser, selected, eyes, result }, name) => {
      const when = Date.parse(utc);
      assert.ok(when >= began && when <= ended && new Date(when).toISOString() === utc, name + ' 측정 시각');
      assert.ok(phone === false && typeof browser === 'string' && browser.trim() && result?.timed === true, name + ' 브라우저와 GPU 측정');
      assert.deepEqual([start.width, start.height, start.dpr], [1180, 820, 2], name + ' 화면 크기');
      assert.ok(start.touch > 0 && typeof start.gpu === 'string' && start.gpu.trim() && !/swiftshader|software|llvmpipe/i.test(start.gpu), name + ' 터치와 GPU');
      assert.ok(start.canvas.length === 2 && start.canvas.every(v => Number.isFinite(v) && v > 0), name + ' 캔버스');
      assert.deepEqual([start.canvas, start.gpu], [base.canvas, base.gpu], name + ' 측정 환경');
      assert.ok(start.t.length === 3 && Math.hypot(...start.t.map((v, i) => v - base.t[i])) < .1, name + ' 시작 위치');
      assert.deepEqual([start.fallen, start.errors], [0, []], name + ' 시작 상태');
      assert.deepEqual(selected, houses, name + ' 건물 목록');
      firstEyes ??= eyes;
      assert.deepEqual(eyes, firstEyes, name + ' 시야 불일치');
      assert.ok(eyes.length === 6 && eyes.every(eye => eye.length === 2 && eye.every(v => v.length === 3 && v.every(Number.isFinite))), name + ' 여섯 시야');
    };
    for (const n of [40, 128]) {
      const pairs = paired(place, n, required, { inspect });
      for (const [mode, , metric, production, candidate, delta, label] of differences(pairs, n)) {
        if (!label) continue;
        assert.ok([production, candidate, delta].every(Number.isFinite), place + ' ' + n + '채 ' + mode + ' ' + metric);
        results.push({ place, n, mode, metric, production, candidate, delta, label });
      }
    }
  }
  return results;
}
