// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
// RESULTS=... node verification/battle-ruins/material-table.mjs
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { read, output } from './browser.mjs';
import { surfaceAt, validate } from './materials.mjs';

const mean = values => values.reduce((n, v) => n + v, 0) / values.length;
const median = values => {
  assert.equal(values.length, 6);
  values.sort((a, b) => a - b);
  return (values[2] + values[3]) / 2;
};
const round = v => Number(v.toFixed(4)), title = { old: '옛 재질', now: '현재 재질' };
const place = '을지로', sampled = read('자리-' + place + '-건물').slice(0, 40).map(b => b.key);
const runs = [], pairs = [], headings = [], detail = [];
let first, previous, counts;
for (let turn = 1; turn <= 12; turn++) {
  const side = surfaceAt(turn), name = [place, turn, side].join('-'), report = read(name);
  assert.ok(report, name);
  first ??= report;
  assert.equal(report.side, side);
  assert.equal(Number(report.run), turn);
  assert.ok(!previous || previous < report.utc, name + ' 순서');
  previous = report.utc;
  assert.deepEqual(read(name + '-chrome').left, []);
  assert.deepEqual(report.steps, [40]);
  assert.equal(report.groups[0].n, 40);
  assert.deepEqual(report.groups[0].extra, []);
  assert.deepEqual(report.groups[0].missing, []);
  assert.deepEqual(report.start.canvas, first.start.canvas);
  assert.equal(report.start.gpu, first.start.gpu);
  assert.equal(report.browser, first.browser);
  assert.deepEqual(report.eyes, first.eyes);
  assert.deepEqual(report.surfaces.rows.map(r => r.key), sampled);
  assert.equal(report.surfaces.hash, first.surfaces.hash, '같은 조각과 위치');
  counts ??= validate(report.surfaces, side);
  assert.deepEqual(validate(report.surfaces, side), counts);
  assert.equal(report.rows.length, 6);
  assert.equal(new Set(report.rows.map(row => row.yaw)).size, 6);
  const record = { turn, side, views: report.rows, over: 0 };
  for (const [k, r] of report.rows.entries()) {
    const frames = read([name, 40, k, '원본'].join('-'));
    assert.equal(r.n, 40);
    assert.equal(r.k, k);
    assert.equal(frames.length, 160);
    for (const key of ['gpu', 'w', 'd', 't', 'gap']) {
      const sorted = frames.map(f => f[key]).sort((a, b) => a - b);
      assert.ok(sorted.every(v => Number.isFinite(v) && v > 0));
      assert.equal(r[key], sorted[80]);
    }
    assert.equal(r.gapOver, frames.filter(f => f.gap > 16.7).length);
    record.over += r.gapOver;
    detail.push([turn, title[side], r.yaw, round(r.gpu), round(r.w), r.d, r.t, r.gapOver, r.wall, r.ground, report.utc]);
  }
  for (const key of ['gpu', 'w', 'd', 't', 'wall', 'ground']) record[key] = mean(record.views.map(r => r[key]));
  runs.push(record);
}
const after = key => runs.filter(r => r.side === key);
for (let i = 0; i < 6; i++) {
  const old = runs.slice(i * 2, i * 2 + 2).find(r => r.side === 'old');
  const now = runs.slice(i * 2, i * 2 + 2).find(r => r.side === 'now');
  pairs.push([i + 1, old.turn, now.turn, ...[old.gpu, now.gpu, now.gpu - old.gpu, old.w, now.w, now.w - old.w].map(round)]);
}
for (let k = 0; k < 6; k++) {
  const gpu = key => after(key).map(r => r.views[k].gpu);
  assert.equal(new Set(runs.map(r => r.views[k].yaw)).size, 1);
  const a = gpu('old'), b = gpu('now'), diff = b.map((v, i) => v - a[i]);
  headings.push([first.rows[k].yaw, ...[median(a), median(b), median([...diff]), ...diff].map(round)]);
}
const summary = ['old', 'now'].map(key => {
  const list = after(key);
  return [title[key], list.length * 6 * 160, ...['gpu', 'w', 'd', 't', 'wall', 'ground'].map(k => round(median(list.map(r => r[k])))),
    list.reduce((n, r) => n + r.over, 0), counts.wall, counts.shard, first.surfaces.hash];
});
function record(file, head, rows) {
  const data = [head, ...rows].map(r => r.join('\t')).join('\n') + '\n';
  writeFileSync(join(output, file + '.tsv'), data);
  if (rows.length < 10) console.log(data);
}
record('materials', ['을지로 40채', '표본', 'GPU ms', '계산 ms', '호출', '삼각형', '벽 호출', '바닥 호출', '간격 16.7ms 초과', '벽 재질이 다른 집', '파편 재질이 다른 집', '모양·배치 SHA-256'], summary);
record('material-pairs', ['짝', '옛 순번', '현재 순번', '옛 GPU ms', '현재 GPU ms', '차이 ms', '옛 계산 ms', '현재 계산 ms', '차이 ms'], pairs);
record('material-directions', ['방향', '옛 GPU ms', '현재 GPU ms', '짝별 차이 중앙값 ms', '1', '2', '3', '4', '5', '6'], headings);
record('material-views', ['순번', '재질', '각도', 'GPU ms', '계산 ms', '호출', '삼각형', '간격 16.7ms 초과', '벽 호출', '바닥 호출', '시작 UTC'], detail);
