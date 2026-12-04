import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = path => readFileSync(resolve(root, path), 'utf8');
const originals = [...read('AUDIT-BACKLOG.md').matchAll(/^\| (0[1-9]|[1-9]\d|100) \|/gmu)].map(match => match[1]);
const additions = read('verification/audit-cases.tsv').trimEnd().split('\n').slice(1).map(row => row.split('\t')[0])
  .concat([...read('AUDIT-EXPANSION.md').matchAll(/^\| (A\d{4}) \|/gmu)].map(match => match[1]));

assert.deepEqual(originals, Array.from({ length: 100 }, (_, i) => String(i + 1).padStart(2, '0')));
assert.deepEqual(additions, Array.from({ length: 1000 }, (_, i) => 'A' + String(i + 1).padStart(4, '0')));
const tasks = new Map(originals.concat(additions).map(id => [id, 'open']));
const audit = spawnSync(process.execPath, ['verification/audit-map-features.mjs'], {
  cwd: root, encoding: 'utf8', timeout: 15_000, maxBuffer: 2 * 1024 * 1024,
});
assert.ok(!audit.error && [0, 1].includes(audit.status), audit.error ?? audit.stderr);
assert.equal(audit.stdout, read('evidence/audit-map-results.ndjson'), '지물 결과가 현재 입력과 다릅니다.');
for (const [index, line] of audit.stdout.trimEnd().split('\n').entries()) {
  const result = JSON.parse(line);
  assert.equal(result.id, additions[index]);
  assert.ok(['pass', 'fail'].includes(result.status));
  tasks.set(result.id, result.status);
}

for (const receipt of JSON.parse(read('evidence/audit-run-receipts.json'))) {
  assert.ok(['pass', 'fail'].includes(receipt.status));
  assert.ok(receipt.ids.length && receipt.observation && receipt.environment && /^[a-f0-9]{7,64}$/u.test(receipt.candidate));
  for (const file of receipt.evidence) {
    const target = resolve(root, file);
    assert.ok(!relative(root, target).startsWith('..') && existsSync(target), file);
  }
  assert.ok(receipt.evidence.length);
  for (const id of receipt.ids) {
    assert.notEqual(id, 'A1000', 'A1000은 다른 과제의 결과로 판정합니다.');
    assert.equal(tasks.get(id), 'open', `${id}의 판정이 중복되거나 목록에 없습니다.`);
    tasks.set(id, receipt.status);
  }
}

if ([...tasks].every(([id, status]) => id === 'A1000' || status === 'pass')) tasks.set('A1000', 'pass');
for (const [label, ids] of [['기존', originals], ['추가', additions]]) {
  const group = ids.map(id => tasks.get(id));
  console.log(`${label} ${group.length}개 · 통과 ${group.filter(status => status === 'pass').length} · 실패 ${group.filter(status => status === 'fail').length} · 미확인 ${group.filter(status => status === 'open').length}`);
}
if (process.argv.includes('--complete') && [...tasks.values()].some(status => status !== 'pass')) {
  process.exitCode = 1;
}
