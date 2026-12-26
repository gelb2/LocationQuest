import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { versionOf } from '../scripts/version.mjs';

test('develop 에서 나온 가지도 그 안에 든 운영 판의 번호를 받는다', t => {
  const root = mkdtempSync(join(tmpdir(), 'lq-version-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd: root, stdio: 'pipe' });
  const write = text => { writeFileSync(join(root, 'game-map/a.js'), text); git('add', 'game-map/a.js'); git('commit', '-qm', text); };
  git('init', '-qb', 'main'); mkdirSync(join(root, 'game-map')); write('one');
  git('switch', '-qc', 'develop');
  for (const n of [9, 10]) { write('v' + n); git('switch', '-q', 'main'); git('merge', '-q', '--no-ff', '-m', 'release', 'develop'); git('tag', 'v1.0.' + n); git('switch', '-q', 'develop'); }
  assert.deepEqual([versionOf(root).version, versionOf(root).changed], ['1.0.10', false]);
  write('next');
  assert.deepEqual([versionOf(root).version, versionOf(root).changed], ['1.0.10', true]);
  assert.equal(versionOf(root, 'v1.0.9^2').version, '1.0.9');
});
