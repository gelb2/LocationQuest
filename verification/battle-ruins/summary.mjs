// 정본: [지도 전투](../../game-mode/README.md#지도-전투)
// RESULTS=... node verification/battle-ruins/summary.mjs
// 한 회의 여섯 방향은 같은 비중으로 평균하고 여섯 회의 중앙값으로 판정한다. 16.7ms 초과 장 수는 원본에서 다시 센다.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spots, output, read } from './browser.mjs';

const levels = [0, 20, 40, 100, 128], total = 6, views = 6, perView = 160;
const sum = (rows, key) => rows.reduce((s, r) => s + r[key], 0);
const mean = (rows, key) => sum(rows, key) / rows.length;
const median = values => values.sort((a, b) => a - b)[values.length >> 1];
const rounded = (v, precision = 2) => Number(v.toFixed(precision));
const rows = [], paired = [], check = [], raw = [], turns = [], headings = [];
function middle(values) {
  assert.equal(values.length, total);
  values.sort((a, b) => a - b);
  return (values[2] + values[3]) / 2;
}
const perRound = (rows, key) => Array.from({ length: total }, (_, i) => mean(rows.filter(r => r.i === i + 1), key));
const score = (rows, key) => middle(perRound(rows, key));
const round = ['a', 'b'];
for (const place of Object.keys(spots)) {
  const frame = read('자리-' + place);
  const found = read('자리-' + place + '-건물');
  assert.equal(new Set(found.map(b => b.key)).size, 128);
  let first, previous;
  for (let i = 1; i <= total; i++) for (const side of round) {
    const name = [place, i, side].join('-'), report = read(name);
    assert.ok(report, '빠진 결과 ' + name);
    first ??= report;
    assert.equal(report.browser, first.browser);
    assert.deepEqual(report.steps, levels);
    assert.deepEqual(report.start.canvas, frame.canvas);
    assert.equal(report.start.gpu, frame.gpu);
    const chrome = read(name + '-chrome');
    assert.ok(chrome.pids.length > 0);
    assert.deepEqual(chrome.left, []);
    assert.deepEqual(report.eyes, first.eyes);
    assert.ok(!previous || previous < report.utc, '판을 번갈아 잰 차례 확인 ' + name);
    previous = report.utc;
    assert.equal(report.rows.length, views * levels.length);
    assert.equal(report.groups.length, levels.length);
    for (const n of levels) {
      const group = report.groups.find(g => g.n === n);
      assert.equal(group.n, n);
      assert.deepEqual(group.extra, []);
      assert.deepEqual(group.missing, []);
      assert.deepEqual(group.errors, []);
      assert.equal(group.enemies, 0);
      if (side === 'b') {
        assert.equal(group.stock.overflow, 0);
        assert.equal(group.ground.overflow, 0);
      }
      const subset = report.rows.filter(row => row.n === n);
      assert.deepEqual(subset.map(r => r.k), [0, 1, 2, 3, 4, 5]);
      assert.equal(new Set(subset.map(r => r.yaw)).size, views);
      if (n > 0) {
        assert.ok(group.walls > 0);
        assert.ok(sum(subset, 'wall') > 0 && sum(subset, 'ground') > 0, '실제 잔해 그리기 누락 ' + name);
      }
      for (const r of subset) {
        if (side === 'b') assert.equal(r.wall, r.wallMaterials, name + ' 한 재질에 그리기 한 번');
        const frames = read([name, n, r.k, '원본'].join('-'));
        assert.equal(frames.length, perView);
        assert.equal(r.frames, perView);
        for (const key of ['d', 't', 'gpu', 'w', 'gap']) {
          const values = frames.map(row => row[key]);
          assert.ok(values.every(v => v > 0 && Number.isFinite(v)));
          assert.equal(median(values), r[key]);
          if (key === 'd' || key === 't') continue;
          assert.equal(values.filter(t => t > 16.7).length, r[key + 'Over']);
        }
        raw.push({ place, i, side, ...r, walls: group.walls, pieces: group.ground.active, utc: report.utc,
          created: group.allocations.createBuffer || 0, linked: group.allocations.linkProgram || 0 });
      }
    }
  }
  const at = (side, n) => raw.filter(r => r.place === place && r.side === side && r.n === n);
  for (const n of levels) {
    const both = [place, n];
    for (const side of round) {
      const sample = at(side, n);
      assert.equal(sample.length, total * views);
      const row = [place, n, side, sum(sample, 'frames')];
      for (const key of ['d', 't', 'gpu', 'w', 'gap', 'wall', 'ground', 'instances', 'wallTriangles']) row.push(rounded(score(sample, key), 3));
      for (const key of ['gapOver', 'gpuOver', 'wOver', 'programs']) row.push(sum(sample, key));
      row.push(rounded(mean(sample, 'gpu'), 3), rounded(mean(sample, 'w'), 3));
      rows.push(row);
      for (let i = 1; i <= total; i++) {
        const subset = sample.filter(r => r.i === i);
        assert.equal(subset.length, views);
        turns.push([place, n, side, i, ...['gpu', 'w', 'd', 't', 'wall', 'ground'].map(k => rounded(mean(subset, k), 4)), sum(subset, 'gapOver')]);
      }
      for (let k = 0; k < views; k++) {
        const face = sample.filter(r => r.k === k), gpu = face.map(r => r.gpu);
        assert.equal(new Set(face.map(r => r.yaw)).size, 1);
        headings.push([place, n, side, face[0].yaw, rounded(middle([...gpu]), 4), rounded(Math.min(...gpu), 4), rounded(Math.max(...gpu), 4),
          rounded(middle(face.map(r => r.w)), 4), ...gpu.map(v => rounded(v, 4))]);
      }
    }
    for (const key of ['d', 't', 'gpu', 'w', 'gapOver', 'wall', 'ground']) {
      const value = s => key === 'gapOver' ? sum(s, key) : rounded(score(s, key), key === 't' ? 0 : 2);
      both.push(value(at('a', n)) + ' → ' + value(at('b', n)));
    }
    paired.push(both);
  }
  for (const side of round) {
    const full = at(side, 100), empty = at(side, 0);
    const delta = key => score(full, key) - score(empty, key);
    const pass = delta('gpu') <= 1 && delta('w') <= 1;
    const byStyle = full.every(r => r.wall === r.wallMaterials);
    check.push([place, side, ...['gpu', 'w', 'd', 't'].map(k => rounded(delta(k), 3)), pass ? '통과' : '초과', byStyle ? '한 번' : '중복', rounded(score(full, 'wall'), 3), rounded(score(full, 'wallMaterials'), 3)]);
  }
}
function record(file, head, data) {
  const text = [head, ...data].map(v => v.join('\t')).join('\n') + '\n';
  writeFileSync(join(output, file + '.tsv'), text);
  if (data.length <= 30) console.log(text);
}
record('before-after', ['동네', '부순 집', '드로우콜', '삼각형', 'GPU ms', '계산 ms', '16.7ms 초과 장', '남은 벽 드로우콜', '바닥 파편 드로우콜'], paired);
record('check', ['동네', '판', 'GPU 증가 ms', '계산 증가 ms', '드로우콜 증가', '삼각형 증가', '100채 시간', '같은 벽 재질', '남은 벽 드로우콜', '남은 벽 재질'], check);
record('stats', ['동네', '부순 집', '판', '표본', '드로우콜', '삼각형', 'GPU ms', '계산 ms', '간격 ms', '남은 벽 드로우콜', '바닥 파편 드로우콜', '파편 수', '남은 벽 삼각형', '간격 16.7ms 초과', 'GPU 16.7ms 초과', '계산 16.7ms 초과', '셰이더 연결', '36개 GPU 평균 ms', '36개 계산 평균 ms'], rows);
record('turns', ['동네', '부순 집', '판', '차례', 'GPU ms', '계산 ms', '드로우콜', '삼각형', '남은 벽 호출', '바닥 파편 호출', '간격 16.7ms 초과'], turns);
record('directions', ['동네', '부순 집', '판', '각도', 'GPU 중앙 ms', 'GPU 최소 ms', 'GPU 최대 ms', '계산 중앙 ms', 'GPU 1회', '2회', '3회', '4회', '5회', '6회'], headings);
record('views', ['동네', '차례', '판', '부순 집', '방향', '각도', '표본', '드로우콜', '삼각형', 'GPU ms', '계산 ms', '간격 ms', '간격 16.7ms 초과', 'GPU 16.7ms 초과', '계산 16.7ms 초과', '그린 벽 드로우콜', '그린 벽 재질', '그린 파편 드로우콜', '그린 벽 삼각형', '그린 파편 수', '벽이 남은 집', '파편 수', '측정 중 셰이더 연결', '무너질 때 버퍼 생성', '무너질 때 셰이더 연결', '시작 UTC'],
  raw.map(r => [r.place, r.i, r.side, r.n, r.k, r.yaw, r.frames, r.d, r.t, rounded(r.gpu, 6), rounded(r.w, 3), rounded(r.gap, 3),
    r.gapOver, r.gpuOver, r.wOver, r.wall, r.wallMaterials, r.ground, r.wallTriangles, r.instances, r.walls, r.pieces, r.programs, r.created, r.linked, r.utc]));
