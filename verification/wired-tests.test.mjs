// 정본: [검증 범위](../PRD.md#검증-범위)
// 추적 중인 테스트 파일이 모두 루트 package.json의 스크립트에 걸리는지 본다.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const root = join(import.meta.dirname, '..');
/** 스크립트에 넣을 수 없는 파일과 이유. 고치면 여기서 지운다. */
const excused = {
  'game-mode/tools/unit-factory/tests/air.test.mjs': '중간·먼 모형의 삼각형이 airLimits 상한을 넘어 56개 중 10개가 실패한다',
  'game-map/tools/factory/revive/restore/seoul-subjects.test.js': '가져다 쓰는 ../tools/shots.mjs가 없는 복원 자료다',
};

const tracked = execFileSync('git', ['-C', root, 'ls-files', '-z', '--', '*.test.js', '*.test.mjs'], { encoding: 'utf8', maxBuffer: 1 << 26 }).split('\0').filter(Boolean);
const { scripts } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const patterns = Object.values(scripts).flatMap(script => script.split(/\s+/)).map(word => word.replace(/^['"]|['"]$/g, '')).filter(word => /\.test\.m?js$/.test(word));
const found = new Map(patterns.map(pattern => [pattern, globSync(pattern, { cwd: root })]));
const wired = new Set([...found.values()].flat());

test('스크립트의 테스트 경로와 글롭은 모두 파일을 찾는다', () => {
  assert.deepEqual([...found].filter(([, files]) => !files.length).map(([pattern]) => pattern), []);
});

test('추적 중인 테스트는 모두 스크립트에 걸린다', () => {
  assert.deepEqual(tracked.filter(file => !wired.has(file) && !(file in excused)), []);
});

test('예외로 둔 파일은 아직 있고 어느 스크립트에도 걸리지 않는다', () => {
  assert.deepEqual(Object.keys(excused).filter(file => !tracked.includes(file) || wired.has(file)), []);
});
