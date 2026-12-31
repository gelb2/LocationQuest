import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, renameSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fingerprint, separate } from './inputs.mjs';

test('커밋 번호가 같아도 파일 교체, 이동, 삭제를 구별하고 외부 링크를 거부한다', t => {
  const root = mkdtempSync(join(tmpdir(), 'lq-web-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const a = join(root, 'a'), b = join(root, 'b');
  mkdirSync(a);
  mkdirSync(b);
  assert.throws(() => fingerprint(a), /빈 웹/);
  for (const path of [a, b]) {
    writeFileSync(join(path, 'commit'), 'c'.repeat(40));
    writeFileSync(join(path, 'data'), 'abc');
  }
  const base = fingerprint(a);
  assert.deepEqual(fingerprint(b), base);
  writeFileSync(join(b, 'data'), 'xyz');
  assert.notEqual(fingerprint(b).sha256, base.sha256);
  writeFileSync(join(b, 'data'), 'abc');
  renameSync(join(b, 'data'), join(b, 'new'));
  assert.notEqual(fingerprint(b).sha256, base.sha256);
  rmSync(join(b, 'new'));
  assert.equal(fingerprint(b).files, 1);
  symlinkSync(a, join(b, 'link'));
  assert.throws(() => fingerprint(b), /일반 파일/);
  const out = join(root, 'out');
  separate(a, b, out);
  assert.throws(() => separate(a, b, join(a, 'out')), /겹치지/);
  assert.throws(() => separate(a, join(b, 'link'), out), /겹치지/);
});
