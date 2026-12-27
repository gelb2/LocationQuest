// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
// RESULTS=폴더 node verification/battle-ruins/drive-table.mjs [을지로 강남 홍대]
import assert from 'node:assert/strict';
import { appendFileSync, renameSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { output, read, spots } from './browser.mjs';
import { checkDrive } from './motion.mjs';
import { driveName } from './drive.mjs';

const sum = (values, f) => values.reduce((a, v) => a + f(v), 0);
const mean = (values, f) => sum(values, f) / values.length;
const sorted = a => a.sort((x, y) => x - y);
const upper = a => sorted(a)[a.length >> 1];
const middle = a => (sorted(a)[2] + a[3]) / 2;
const timed = ['w', 'gpu', 'gap'];
const keys = [...timed, 'd', 't'];
const identity = x => x;
const change = (a, b) => a === null || b === null ? null : b - a;
const fmt = v => typeof v === 'number' ? Number(v.toFixed(4)) : v ?? '미측정';

export function judge(a, b, n) {
  const delta = change(a, b);
  if (delta === null) return '미측정';
  if (delta > .5 + 1e-9) return '퇴행';
  if (n >= 100 && delta > -2 + 1e-9) return '개선 부족';
  return '통과';
}
export function summary(groups, gpu) {
  assert.equal(groups.length, 6);
  for (const group of groups) assert.ok(group.length > 0, '시야 한 방향의 자료가 없음');
  const frames = groups.flat(), stats = { frames: frames.length };
  for (const key of keys) {
    if (key === 'gpu' && !gpu) {
      assert.ok(frames.every(r => r.gpu === undefined));
      stats.gpu = stats.gpuOver = null;
      continue;
    }
    assert.ok(frames.every(r => r[key] > 0 && Number.isFinite(r[key])), key);
    stats[key] = mean(groups, group => upper(group.map(r => r[key])));
    if (timed.includes(key)) stats[key + 'Over'] = frames.filter(r => r[key] > 16.7).length;
  }
  return stats;
}

export function summarizeDrive(result) {
  const { metres, degrees } = checkDrive(result);
  const { frames } = result, sections = Array.from({ length: 6 }, () => []);
  let radians = 0;
  for (const [i, row] of frames.entries()) {
    if (i) {
      const step = row.eye - frames[i - 1].eye;
      radians += Math.atan2(Math.sin(step), Math.cos(step));
    }
    sections[Math.max(0, Math.min(5, Math.floor(radians * 3 / Math.PI + 1e-9)))].push(row);
  }
  const stats = summary(sections, result.timed);
  const sizes = sorted(frames.map(r => r.matrixBytes));
  return { ...stats, metres, degrees, sent: sizes.filter(x => x > 0).length,
    matrixBytes: sum(sizes, identity), matrixP95: sizes[Math.ceil(frames.length * .95) - 1], matrixMax: sizes.at(-1),
    matrixWrites: sum(frames, r => r.matrixWrites), wallBytes: sum(frames, r => r.wallBytes), bytes: sum(frames, r => r.bytes),
    start: frames[0], end: frames.at(-1), proof: result.proof };
}

function compare(place, mode, n, a, b) {
  assert.equal(a.length, 6);
  assert.equal(b.length, 6);
  const row = [place, mode, n];
  for (const key of keys) {
    const x = a.map(r => r[key]), y = b.map(r => r[key]);
    const none = x[0] === null;
    assert.ok([...x, ...y].every(t => none ? t === null : Number.isFinite(t)));
    const left = none ? null : middle([...x]), right = none ? null : middle([...y]);
    row.push(left, right, change(left, right));
    if (key === 'w' || key === 'gpu') {
      const deltas = x.map((v, i) => change(v, y[i]));
      const avg = none ? null : mean(deltas, identity);
      const sd = none ? null : Math.sqrt(sum(deltas, v => (v - avg) ** 2) / (deltas.length - 1));
      row.push(avg, sd, judge(left, right, n));
    }
  }
  for (const group of [a, b]) {
    row.push(sum(group, r => r.frames));
    for (const k of timed) row.push(group[0][k] === null ? null : sum(group, r => r[k + 'Over']));
  }
  return row;
}
const deltaHead = (title, time = false) => [title + ' 전', title + ' 후', title + ' 후−전',
  ...time ? [title + ' 짝 차이 평균', title + ' 짝 차이 표준편차', title + ' 판정'] : []];
const fields = ['동네', '상태', '부순 집', ...deltaHead('CPU ms', true), ...deltaHead('GPU ms', true),
  ...deltaHead('간격 ms'), ...deltaHead('드로우콜'), ...deltaHead('삼각형'),
  ...['전', '후'].flatMap(s => [s + ' 장수', ...['CPU', 'GPU', '간격'].map(k => s + ' ' + k + ' 16.7ms 초과')])];
const trackHead = ['동네', '부순 집', '차례', '판', '장수', 'CPU ms', 'GPU ms', '간격 ms', '드로우콜', '삼각형', '이동 m', '회전 도',
  '행렬 확인 B', '행렬 전송 장수', '행렬 총 B', '행렬 B/장', '행렬 상위 5% 경계 B', '행렬 최대 B', '행렬 호출 합계', '벽 B/장', '전체 B/장',
  'CPU 16.7ms 초과', 'GPU 16.7ms 초과', '간격 16.7ms 초과', '출발 x', '출발 z', '도착 x', '도착 z', '시작 UTC'];
function table(file, header, rows) {
  for (const row of rows) assert.equal(row.length, header.length);
  const text = [header, ...rows].map(row => row.map(fmt).join('\t')).join('\n') + '\n';
  writeFileSync(join(output, file + '.tsv'), text);
  if (file === 'drive') console.log(text);
}

export function collect(places, { phone = false, sides = ['a', 'b'], still = true } = {}) {
  const rows = [], parts = [], totals = [];
  const file = join(output, 'drive-frames.tsv');
  const perFrame = ['동네', '부순 집', '차례', '판', '장', '경과 ms', 'CPU ms', 'GPU ms', '간격 ms', '행렬 B', '행렬 호출',
    '벽 B', '벽 호출', '전체 B', '전체 호출', '드로우콜', '삼각형', '전차 x', '전차 z', '시야 라디안'];
  writeFileSync(file + '.tmp', perFrame.join('\t') + '\n');
  for (const place of places) {
    const stats = new Map(), add = (mode, n, side, data) => {
      const id = [mode, n, side].join('-');
      if (!stats.has(id)) stats.set(id, []);
      stats.get(id).push(data);
    };
    const expected = read('자리-' + place + '-건물');
    assert.equal(new Set(expected.map(b => b.key)).size, 128);
    const origin = read('자리-' + place);
    let browser, previous;
    for (let i = 1; i <= 6; i++) for (const side of sides) {
      if (still && !phone) {
        const report = read([place, i, side].join('-'));
        for (const n of [0, 20, 40, 100, 128]) {
          const group = report.rows.filter(r => r.n === n);
          assert.equal(group.length, 6);
          const score = { frames: sum(group, r => r.frames) };
          for (const key of keys) score[key] = mean(group, r => r[key]);
          for (const key of timed) score[key + 'Over'] = sum(group, r => r[key + 'Over']);
          add('정지', n, side, score);
        }
      }
      for (const n of [40, 128]) {
        const name = driveName(place, i, side, n), data = read(name);
        assert.ok(data, '빠진 주행 ' + name);
        const { result, start, utc } = data;
        browser ??= data.browser;
        assert.deepEqual([data.place, data.run, data.side, data.n, result.expected, data.phone, data.browser], [place, i, side, n, n, phone, browser]);
        assert.ok(!previous || previous < utc, '두 판을 번갈아 실행했는지 확인 ' + name);
        previous = utc;
        assert.deepEqual(data.selected, expected);
        for (const key of ['canvas', 'dpr', 'width', 'height', 'gpu']) assert.deepEqual(start[key], origin[key]);
        if (!phone) {
          assert.ok(result.timed);
          assert.deepEqual(read(name + '-chrome').left, []);
        }
        if (phone && still) for (const level of n === 40 ? [0, 20, 40] : [100, 128]) {
          const group = data.still.filter(s => s.level === level);
          assert.deepEqual(group.map(s => s.k), [0, 1, 2, 3, 4, 5]);
          assert.ok(group.every(s => s.rows.length === 160));
          add('정지', level, side, summary(group.map(s => s.rows), result.timed));
        }
        const r = summarizeDrive(result);
        const entries = result.frames.map((f, index) => [place, n, i, side, index + 1, f.ms, f.w, f.gpu, f.gap, f.matrixBytes,
          f.matrixWrites, f.wallBytes, f.wallWrites, f.bytes, f.writes, f.d, f.t, f.x, f.z, f.eye].map(fmt).join('\t'));
        appendFileSync(file + '.tmp', entries.join('\n') + '\n');
        add('주행', n, side, r);
        parts.push([place, n, i, side, r.frames, ...keys.map(k => r[k]), r.metres, r.degrees, r.proof, r.sent, r.matrixBytes,
          r.matrixBytes / r.frames, r.matrixP95, r.matrixMax, r.matrixWrites, r.wallBytes / r.frames, r.bytes / r.frames,
          r.wOver, r.gpuOver, r.gapOver, r.start.x, r.start.z, r.end.x, r.end.z, utc]);
      }
    }
    if (still) for (const n of [0, 20, 40, 100, 128]) rows.push(compare(place, '정지', n, ...sides.map(s => stats.get('정지-' + n + '-' + s))));
    for (const n of [40, 128]) {
      const pair = sides.map(s => stats.get('주행-' + n + '-' + s));
      rows.push(compare(place, '주행', n, ...pair));
      const total = [place, n];
      for (const group of pair) {
        const count = sum(group, r => r.frames);
        total.push(count, sum(group, r => r.sent) * 100 / count, sum(group, r => r.matrixBytes) / count,
          sum(group, r => r.wallBytes) / count, sum(group, r => r.bytes) / count);
      }
      total.push(n === 128 && (total[8] >= 10 || total[9] - total[4] >= 16384) ? '여유 둔 시야 시험' : '기준 미만');
      totals.push(total);
    }
  }
  table('drive', fields, rows);
  table('drive-runs', trackHead, parts);
  renameSync(file + '.tmp', file);
  table('uploads', ['동네', '부순 집', ...sides.flatMap(s => ['장수', '행렬 전송 %', '행렬 B/장', '벽 B/장', '전체 B/장'].map(k => s + ' ' + k)), '다음 시험'], totals);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const list = process.argv.slice(2).filter(s => !s.startsWith('--'));
  collect(list.length ? list : Object.keys(spots), { phone: process.argv.includes('--phone'), still: !process.argv.includes('--moving') });
}
