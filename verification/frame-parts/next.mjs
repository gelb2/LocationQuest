// 정본: [프레임 최적화의 차례](../../design/RENDERING-STRATEGY-CANON.md#프레임-최적화의-차례)
// `node next.mjs <표.json>` 은 지금 고칠 항목을 정한다. `node next.mjs --kept|--reverted <항목> <고친 뒤의 표.json>` 은 고친 결과를 적고 다음을 정한다.
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parts } from './parts.mjs';
import { home } from './rule.mjs';

const number = value => typeof value === 'number' && Number.isFinite(value);
/** 표가 빠뜨린 것. 빈 목록이어야 쓴다. */
export function faults(table) {
  const missing = [];
  if (table.format !== 'lq-frame-parts/1') missing.push('형식 이름이 lq-frame-parts/1이 아닙니다.');
  for (const key of ['commit', 'device', 'scene', 'seed', 'picture', 'heat']) if (table[key] === undefined) missing.push(key + ' 칸이 없습니다.');
  if (!number(table.baseline?.mean) || !number(table.baseline?.p95)) missing.push('모두 켠 장면의 평균과 p95가 없습니다.');
  if (!number(table.fit?.r2)) missing.push('회귀식이 설명하는 몫(r2)이 없습니다.');
  for (const { id, name } of parts) {
    const row = table.rows?.find(each => each.id === id);
    if (!row) { missing.push(name + ' 줄이 없습니다.'); continue; }
    if (row.absent) continue; // 그 판이나 장면에 없는 항목이다.
    if (row.laps?.length !== 2 || !row.laps.every(number)) missing.push(name + ': 정순과 역순 두 바퀴가 없습니다.');
    if (!['ms', 'low', 'high'].every(key => number(row.fit?.[key]))) missing.push(name + ': 회귀로 구한 ms와 신뢰구간이 없습니다.');
    for (const key of ['mean', 'p95', 'cpu', 'calls', 'triangles']) if (!number(row.delta?.[key])) missing.push(name + ': ' + key + ' 차이가 없습니다.');
  }
  return missing;
}
/** 신뢰구간이 0 위에 있는 것 가운데 가장 큰 것. 이 표에서 이미 되돌린 항목은 건너뛴다. */
export function choose(table, reverted = []) {
  return table.rows.filter(row => !row.absent && row.fit.low > 0 && !reverted.includes(row.id)).sort((a, b) => b.fit.ms - a.fit.ms)[0];
}
/** 끝났다는 판정은 아이폰에서 잰 표로만 한다. 맥의 값은 휴대폰을 대신하지 않는다. */
export const done = table => /^(아이폰|iphone)/i.test(table.device) && table.baseline.p95 <= 1000 / 60;

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const [first, ...rest] = process.argv.slice(2), result = first === '--kept' || first === '--reverted' ? first.slice(2) : undefined;
  const path = resolve(result ? rest[1] : first), table = JSON.parse(readFileSync(path, 'utf8')), missing = faults(table), at = home(), logFile = join(at, 'log.json');
  if (missing.length) { console.error('쓸 수 없는 표입니다.\n' + missing.join('\n')); process.exit(1); }
  mkdirSync(at, { recursive: true });
  const log = existsSync(logFile) ? JSON.parse(readFileSync(logFile, 'utf8')) : [];
  if (result) { log.push({ item: rest[0], result, at: new Date().toISOString(), table: path, p95: table.baseline.p95, mean: table.baseline.mean }); writeFileSync(logFile, JSON.stringify(log, null, 1) + '\n'); }
  // 하나라도 남기면 몫이 달라지므로 되돌린 항목도 다시 겨룬다.
  const last = log.findLastIndex(entry => entry.result === 'kept'), reverted = log.slice(last + 1).filter(entry => entry.result === 'reverted').map(entry => entry.item);
  const row = done(table) ? undefined : choose(table, reverted), now = join(at, 'now.json');
  writeFileSync(now, row ? JSON.stringify({ id: row.id, name: row.name, ms: row.fit.ms, low: row.fit.low, high: row.fit.high, device: table.device, commit: table.commit, table: path, at: new Date().toISOString() }, null, 1) + '\n' : 'null\n');
  for (const [rank, each] of table.rows.filter(entry => !entry.absent).sort((a, b) => b.fit.ms - a.fit.ms).entries()) console.log(`${rank + 1}위 ${each.name} ${each.fit.ms.toFixed(2)}ms (${each.fit.low.toFixed(2)}~${each.fit.high.toFixed(2)})`);
  console.log(row ? `지금 고칠 항목: ${row.name}(${row.id})` : done(table) ? '60프레임에 닿았습니다. 고칠 항목이 없습니다.' : '남은 항목의 몫이 잰 오차 안에 있습니다. 장면이나 항목을 더 나눠 다시 잽니다.');
}
