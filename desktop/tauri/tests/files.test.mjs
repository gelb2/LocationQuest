import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { answers, chosen, differences, place, sources } from '../scripts/files.mjs';

function project(t) {
  const root = mkdtempSync(join(tmpdir(), 'lq-app-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const cheat of [false, true]) for (const [name, path] of sources(root, cheat)) {
    const file = /\.\w+$/.test(name) ? path : join(path, 'one.json');
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, (cheat ? 'cheat ' : '') + name);
  }
  return root;
}
const texts = answers({ copy: '{"a":1}', edits: { v: 1 } });

test('광주 자료는 고르지 않고 치트판은 치트 빌드에서 읽는다', t => {
  const root = project(t);
  mkdirSync(join(root, 'public/game-map/tiles'), { recursive: true });
  writeFileSync(join(root, 'public/game-map/tiles/a.json'), 'gwangju');
  const files = chosen(root, false);
  assert.ok(files.has('game-map/cities/seoul/one.json') && files.has('game-mode/audio/one.json'));
  assert.ok(![...files.keys()].some(name => name.startsWith('game-map/tiles') || name.includes('cheat')));
  assert.match(chosen(root, true).get('game-map/index.html'), /cheat-build/);
});

test('빌드에 없는 파일과 링크를 받지 않는다', t => {
  const root = project(t);
  symlinkSync('/etc/hosts', join(root, 'public/game-map/assets/link'));
  assert.throws(() => chosen(root, false), /링크/);
  rmSync(join(root, 'public/game-map/assets'), { recursive: true });
  assert.throws(() => chosen(root, false), /웹 빌드에 없는 파일: public\/game-map\/assets/);
});

test('앱의 파일이 바뀌거나 빠지거나 더 있으면 찾는다', t => {
  const root = project(t), out = join(root, 'app'), files = chosen(root, false);
  place(files, texts, out);
  assert.deepEqual(differences(files, texts, out).wrong, []);
  writeFileSync(join(out, 'game-map/index.html'), 'edited');
  rmSync(join(out, 'icon.svg'));
  writeFileSync(join(out, 'extra.js'), 'x');
  writeFileSync(join(out, 'api/visitor.json'), 'x');
  assert.deepEqual(differences(files, texts, out).wrong.sort(), ['다름 api/visitor.json', '다름 game-map/index.html', '더 있음 extra.js', '빠짐 icon.svg']);
});
