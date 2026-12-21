// 정본: [문서와 코드의 연결 검사](../CANONICAL.md#문서와-코드의-연결-검사)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inspectDocumentLinks } from './check-doc-links.mjs';

test('첫 문서에서 폴더 안내와 참조식·HTML 링크를 따라가고 고립된 순환을 구분한다', t => {
  const root = mkdtempSync(join(tmpdir(), 'lq-doc-graph-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'notes'));
  writeFileSync(join(root, 'CANONICAL.md'), '[기록](notes/)\n');
  writeFileSync(join(root, 'notes', 'README.md'), '<a href="first.md">처음</a>\n<a href="bad.md">실패</a>\n');
  writeFileSync(join(root, 'notes', 'first.md'), '[근거][id]\n[id]: second.md\n[틀림]: no.md\n');
  writeFileSync(join(root, 'notes', 'second.md'), '<!-- [제외](missing.md) -->\n');
  writeFileSync(join(root, 'notes', 'a.md'), '[다음](b.md)\n');
  writeFileSync(join(root, 'notes', 'b.md'), '[이전](a.md)\n');
  const { errors, unreachable } = inspectDocumentLinks(root);
  assert.deepEqual(unreachable.sort(), ['notes/a.md', 'notes/b.md']);
  assert.deepEqual(errors.filter(msg => msg.startsWith('notes/')).map(msg => msg.split(' ')[2]).sort(), ['bad.md', 'no.md']);
});

function check(t, links) {
  const root = mkdtempSync(join(tmpdir(), 'lq-doc-links-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'records'));
  writeFileSync(join(root, 'CANONICAL.md'), '# 등급\n');
  writeFileSync(join(root, 'code.js'), 'const x = 1;\nconst y = 2;\n');
  writeFileSync(join(root, 'no-newline.ts'), 'export const id = 1;');
  writeFileSync(join(root, 'records', 'test.md'), links.map(link => '[근거](' + link + ')').join('\n'));
  return inspectDocumentLinks(root).errors.filter(message => message.startsWith('records/test.md:'));
}

test('마지막 줄과 파일 끝의 개행을 구분하고 줄 범위의 양 끝을 확인한다', t => {
  const invalid = ['../code.js#L0', '../code.js#L2-L1', '../code.js#L3', '../code.js#L1-L3',
    '../no-newline.ts#L1-2', '../records/#L1', '../CANONICAL.md#L2'];
  const errors = check(t, ['../code.js#L2', '../code.js#L1-L2', '../no-newline.ts#L1', '../CANONICAL.md#등급', ...invalid]);
  assert.equal(errors.length, invalid.length);
  for (const link of invalid) assert.ok(errors.some(error => error.includes(link)));
});

test('저장소 밖을 거쳐 다시 들어오는 링크와 잘못된 주소를 거부한다', t => {
  const errors = check(t, ['../code.js', '../../HeavyMach/README.md', '../../LocationQuest/code.js',
    '../../../Git/LocationQuest/code.js', '../%2e%2e/LocationQuest/code.js', '../bad-%xx']);
  assert.equal(errors.length, 4);
  assert.equal(errors.filter(e => e.includes('저장소 밖')).length, 3);
  assert.equal(errors.filter(e => e.includes('인코딩')).length, 1);
});
