// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
// node verification/battle-ruins/parts-table.mjs a
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { read, output } from './browser.mjs';

const side = process.argv[2] || 'a';
const names = { wall: '남은 벽', ground: '바닥 파편', frame: '기둥·보·철근', shadow: '잔해의 그림자' };
const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
const mid = a => {
  assert.equal(a.length, 6);
  a.sort((x, y) => x - y);
  return (a[2] + a[3]) / 2;
};
const round = v => Number(v.toFixed(4));
const samples = [], table = [], directions = [], detail = [];
let base;
for (let i = 1; i <= 6; i++) {
  const id = ['부분', side, i].join('-'), data = read(id);
  assert.ok(data, '빠진 측정 ' + id);
  base ??= data;
  assert.deepEqual(data.keys, base.keys);
  assert.equal(new Set(data.keys).size, 40);
  assert.deepEqual(data.eyes, base.eyes);
  assert.equal(data.browser, base.browser);
  assert.equal(data.start.gpu, base.start.gpu);
  assert.deepEqual(data.start.canvas, base.start.canvas);
  assert.deepEqual(data.fell.extra, []);
  assert.deepEqual(data.fell.missing, []);
  assert.equal(data.rows.length, 54);
  assert.equal(new Set(data.rows.map(r => r.yaw)).size, 6);
  assert.deepEqual(read(id + '-chrome').left, []);
  for (let k = 0; k < 6; k++) {
    const facing = data.rows.filter(row => row.k === k);
    assert.equal(facing.length, 9);
    assert.equal(new Set(facing.map(r => r.off)).size, 5);
    for (const [step, r] of facing.entries()) {
      const frames = read([id, k, step, '원본'].join('-'));
      assert.equal(r.step, step);
      assert.equal(frames.length, 160);
      assert.deepEqual(r.position, data.eyes[k][0]);
      assert.equal(r.pending, false);
      for (const key of ['gpu', 'd', 'w', 't']) {
        const values = frames.map(f => f[key]).sort((a, b) => a - b);
        assert.ok(values.every(x => x > 0 && Number.isFinite(x)));
        assert.equal(r[key], values[80]);
      }
      detail.push([i, k, r.yaw, step, names[r.off] ?? '모두 켬', r.frames, round(r.gpu), round(r.w), r.d, r.t,
        ...Object.keys(names).map(key => r.calls[key]), data.utc]);
      if (step % 2 === 0) { assert.equal(r.off, 'all'); continue; }
      const prev = facing[step - 1], next = facing[step + 1], key = r.off;
      assert.equal(r.calls[key], 0);
      const on = (prev.gpu + next.gpu) / 2;
      samples.push({ i, k, key, yaw: r.yaw, on, off: r.gpu, delta: on - r.gpu,
        onCalls: (prev.d + next.d) / 2, offCalls: r.d, covered: prev.calls[key] > 0 && next.calls[key] > 0 });
    }
  }
}
for (const [key, name] of Object.entries(names)) {
  const group = samples.filter(r => r.key === key);
  assert.equal(group.length, 36);
  const score = field => mid(Array.from({ length: 6 }, (_, j) => avg(group.filter(r => r.i === j + 1).map(r => r[field]))));
  assert.ok(group.every(r => !r.covered || r.key === 'shadow' || r.onCalls > r.offCalls), '끄고 켠 호출 수 ' + key);
  assert.ok(group.some(r => r.covered));
  table.push([name, ...['on', 'off', 'delta', 'onCalls', 'offCalls'].map(k => round(score(k))), group.filter(r => r.covered).length]);
  for (let k = 0; k < 6; k++) {
    const facing = group.filter(r => r.k === k), values = facing.map(r => r.delta);
    directions.push([name, facing[0].yaw, ...['on', 'off', 'delta'].map(key => round(mid(facing.map(r => r[key])))),
      round(Math.min(...values)), round(Math.max(...values)), ...values.map(round)]);
  }
}
function record(file, header, rows) {
  const text = [header, ...rows].map(row => row.join('\t')).join('\n') + '\n';
  writeFileSync(join(output, file + '-' + side + '.tsv'), text);
  if (rows.length === 4) console.log(text);
}
record('parts', ['하나씩 끈 대상', '켰을 때 GPU ms', '껐을 때 GPU ms', '전후와 비교한 차이 ms', '켰을 때 호출', '껐을 때 호출', '실제 그리기를 확인한 방향 수(36개)'], table.sort((a, b) => b[3] - a[3]));
record('part-directions', ['대상', '방향', '켬 ms', '끔 ms', '차이 ms', '최소 차이', '최대 차이', '1회', '2회', '3회', '4회', '5회', '6회'], directions);
record('part-views', ['회', '방향', '각도', '순서', '끈 대상', '표본', 'GPU ms', '계산 ms', '호출', '삼각형', '확인 장의 벽', '바닥', '골조', '그림자', '시작 UTC'], detail);
