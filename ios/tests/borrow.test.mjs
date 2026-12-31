import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { borrow, giveBack } from '../scripts/borrow.mjs';

/** 여러 저장소가 함께 쓰는 폴더를 흉내 낸다. 시각은 오래된 것으로 둔다. */
function shared(work) {
  const root = mkdtempSync(join(tmpdir(), 'lq-borrow-')), folder = join(root, 'ios-api'), note = join(root, 'note.json'), file = join(folder, 'Package.resolved');
  mkdirSync(folder); writeFileSync(join(folder, 'Package.swift'), 'swift');
  const old = path => utimesSync(path, 1e9, 1e9), look = () => ({ names: readdirSync(folder).sort(), time: statSync(folder).mtimeMs, text: existsSync(file) ? readFileSync(file, 'utf8') : undefined });
  old(folder);
  try { return work({ folder, note, file, old, look }); } finally { rmSync(root, { recursive: true }); }
}

test('없던 파일은 지우고, 굽는 동안 생긴 폴더도 치우고, 시각까지 되돌린다', () => shared(({ folder, note, file, look }) => {
  const before = look(), back = borrow(folder, 'ours', note);
  assert.equal(readFileSync(file, 'utf8'), 'ours');
  assert.equal(statSync(folder).mtimeMs, before.time, '놓을 때도 시각이 그대로여야 타우리를 다시 굽지 않는다');
  writeFileSync(file, 'swiftpm 이 고쳐 적음'); mkdirSync(join(folder, '.build')); mkdirSync(join(folder, '.swiftpm'));
  back();
  assert.deepEqual(look(), before);
  assert.ok(!existsSync(note));
  back();
  assert.deepEqual(look(), before, '두 번 불러도 같다');
}));
test('있던 파일은 원래 글과 시각으로 돌리고, 있던 폴더와 모르는 이름은 만지지 않는다', () => shared(({ folder, note, file, old, look }) => {
  writeFileSync(file, 'theirs'); mkdirSync(join(folder, '.build')); writeFileSync(join(folder, '.build/kept'), '1'); old(file); old(folder);
  const back = borrow(folder, 'ours', note);
  writeFileSync(join(folder, 'other'), '2');
  back();
  assert.deepEqual([look().text, statSync(file).mtimeMs, look().names], ['theirs', 1e12, ['.build', 'Package.resolved', 'Package.swift', 'other']]);
  assert.equal(readFileSync(join(folder, '.build/kept'), 'utf8'), '1');
}));
test('강제로 꺼져 돌려놓지 못한 것은 다음에 빌릴 때 먼저 돌려놓는다', () => shared(({ folder, note, look }) => {
  const before = look();
  borrow(folder, 'ours', note);
  // 이미 끝난 프로세스의 번호로 바꿔, 빌린 대본이 죽은 것으로 만든다.
  const { pid } = spawnSync(process.execPath, ['-e', '']);
  writeFileSync(note, JSON.stringify({ ...JSON.parse(readFileSync(note, 'utf8')), pid }));
  borrow(folder, 'next', note)();
  assert.deepEqual(look(), before);
}));
test('살아 있는 다른 대본이 빌려 쓰는 동안에는 빌리지 않는다', () => shared(({ folder, note, file }) => {
  borrow(folder, 'ours', note);
  assert.throws(() => borrow(folder, 'other', note), /다른 작업 사본이 앱을 굽고 있습니다/);
  assert.equal(readFileSync(file, 'utf8'), 'ours');
  giveBack(note);
}));
