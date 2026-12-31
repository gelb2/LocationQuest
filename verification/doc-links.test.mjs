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
  assert.deepEqual(errors.filter(msg => msg.includes('닿지 않습니다')).map(msg => msg.split(':')[0]).sort(), unreachable);
  assert.deepEqual(errors.filter(msg => msg.startsWith('notes/') && !msg.includes('닿지 않습니다')).map(msg => msg.split(' ')[2]).sort(), ['bad.md', 'no.md']);
});

function check(t, links) {
  const root = mkdtempSync(join(tmpdir(), 'lq-doc-links-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'records'));
  writeFileSync(join(root, 'CANONICAL.md'), '# 등급\n[근거](records/test.md)\n');
  writeFileSync(join(root, 'code.js'), 'const x = 1;\nconst y = 2;\n');
  writeFileSync(join(root, 'no-newline.ts'), 'export const id = 1;');
  writeFileSync(join(root, 'records', 'test.md'), links.map(link => '[근거](' + link + ')').join('\n'));
  return inspectDocumentLinks(root).errors.filter(message => message.startsWith('records/test.md:'));
}

test('마지막 줄과 파일 끝의 개행을 구분하고 줄 범위의 양 끝을 확인한다', t => {
  const invalid = ['../code.js#L0', '../code.js#L2-L1', '../code.js#L3', '../code.js#L1-L3',
    '../no-newline.ts#L1-2', '../records/#L1', '../CANONICAL.md#L3'];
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

const top = grade => `[${grade}](CANONICAL.md#문서-등급) · [PRD](PRD.md)`;
// 정본 하나, 안내 하나, 기록 하나와 그 기록의 영문판이 있는 저장소에 파일을 더해 틀린 줄을 돌려준다.
function rank(t, extra) {
  const root = mkdtempSync(join(tmpdir(), 'lq-doc-rank-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const files = {
    'PRD.md': `# PRD\n\n${top('PRD')}\n`,
    'CANONICAL.md': `# 관계도\n\n${top('정본')}\n\n## 문서 등급\n\n[지도](MAP-CANON.md) [안내](GUIDE.md) [기록](records/OLD-20261201.md)\n`,
    'MAP-CANON.md': `# 지도\n\n${top('정본')}\n\n## 높이\n`,
    'GUIDE.md': `# 안내\n\n${top('안내')}\n\n## 실행\n`,
    'records/OLD-20261201.md': '# 옛일\n\n[기록](../CANONICAL.md#문서-등급) · 2026-12-01 · [PRD](../PRD.md)\n',
    ...extra,
  };
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  const { errors, behind } = inspectDocumentLinks(root);
  return { errors: errors.filter(message => /주석|정본이라고|담당 정본 \[|출처|닿지|날짜|원문/u.test(message)), behind };
}

test('위계가 맞는 저장소는 통과한다', t => {
  assert.deepEqual(rank(t, { 'game.js': '// 정본: [지도](MAP-CANON.md#높이) · 안내: [실행](GUIDE.md#실행)\nconst made = "정본: [없음](no.md)";\n' }), { errors: [], behind: [] });
});

test('코드 주석이 가리키는 문서와 절, 정본 이름표의 등급을 본다', t => {
  const { errors } = rank(t, { 'game.js': '// [지도](MAP-CANON.md#깊이)\n// [없음](NO.md)\n// 정본: [실행](GUIDE.md#실행)\n// 정본: [옛일](records/OLD-20261201.md)\n' });
  assert.deepEqual(errors.map(message => message.split(':')[1]).sort(), ['1', '2', '3', '4']);
});

test('안내와 기록을 정본으로 부르거나 기록을 규칙의 출처로 삼은 문서를 찾는다', t => {
  const { errors } = rank(t, {
    'MAP-CANON.md': `# 지도\n\n${top('정본')}\n\n## 높이\n\n높이는 [옛일](records/OLD-20261201.md)을 따른다.\n근거: [옛일](records/OLD-20261201.md)\n[실행 정본](GUIDE.md)\n`,
    'PRD.md': `# PRD\n\n${top('PRD')}\n\n## 첫 시험 범위\n\n| 번호 | 범위 | 정본 |\n| --- | --- | --- |\n| LQ-01 | 지도 | [지도](MAP-CANON.md) · [실행](GUIDE.md) |\n| LQ-02 | 지도 | [지도](MAP-CANON.md) · 안내: [실행](GUIDE.md) |\n`,
  });
  assert.equal(errors.length, 3);
  for (const part of ['출처', '정본이라고', "'LQ-01'"]) assert.ok(errors.some(message => message.includes(part)), part);
});

test('외톨이 문서와 위계 줄에 날짜가 없는 기록을 찾는다', t => {
  const { errors } = rank(t, { 'records/NEW-20261202.md': '# 새 일\n\n[기록](../CANONICAL.md#문서-등급) · [PRD](../PRD.md)\n' });
  assert.equal(errors.filter(message => message.startsWith('records/NEW-20261202.md')).length, 2);
});

test('영문판의 원문 링크와 밀린 절을 가른다', t => {
  const english = source => `# Map\n\n[Canon](CANONICAL.en.md#document-grades) · [한국어 원문](${source})\n`;
  const { errors, behind } = rank(t, {
    'CANONICAL.md': `# 관계도\n\n${top('정본')}\n\n## 문서 등급\n\n[지도](MAP-CANON.md) [안내](GUIDE.md) [기록](records/OLD-20261201.md) [en](en/MAP-CANON.en.md) [en](en/GUIDE.en.md)\n`,
    'en/MAP-CANON.en.md': english('../MAP-CANON.md'), 'en/GUIDE.en.md': english('../NO.md'),
  });
  assert.deepEqual(errors.map(message => message.split(':')[0]), ['en/GUIDE.en.md']);
  assert.equal(behind.length, 1);
  assert.match(behind[0], /국문 2, 영문 1, '높이'부터/u);
});
