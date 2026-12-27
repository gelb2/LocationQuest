// 정본: [새 그래픽을 넣는 조건](../../design/RENDERING-STRATEGY-CANON.md#새-그래픽을-넣는-조건)
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { build } from 'vite';
import { findBans, folders, scan, sources, told } from './frustum-ban.mjs';
import { overdue } from './stage.mjs';
import { drawRules } from './vite.mjs';

const lines = (text, file = 'a.js') => findBans(file, text).map(({ line }) => line);

test('게임에 있던 다섯 꼴을 그대로 잡는다', () => {
  for (const text of [
    'for (const each of meshes) { each.layers.set(unitLayer); each.frustumCulled = each.visible = false; }',
    'mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = mesh.frustumCulled = mesh.visible = false;',
    'piece.visible = piece.frustumCulled = piece.matrixAutoUpdate = piece.matrixWorldAutoUpdate = false;',
    'mesh.count = 0; mesh.frustumCulled = mesh.matrixWorldAutoUpdate = false; mesh.layers.set(unitLayer);',
    'mesh.frustumCulled = Boolean(fighting && crowd.steady);',
  ]) assert.deepEqual(lines(text), [1], text);
});

test('끄거나 다른 값을 넣는 모든 꼴을 잡는다', () => {
  for (const text of [
    'mesh.frustumCulled = false', 'mesh.frustumCulled=false', 'mesh.frustumCulled =\n  false', 'mesh.frustumCulled = (false)', 'mesh?.a.frustumCulled = 0', 'mesh.frustumCulled = !1',
    'mesh.frustumCulled = on', 'mesh.frustumCulled = on ? true : false', 'mesh.frustumCulled &&= on', 'mesh.frustumCulled ||= true', 'mesh.frustumCulled = other.frustumCulled', 'delete mesh.frustumCulled',
    '(mesh.frustumCulled) = false', 'mesh.frustum\\u0043ulled = false',
    'Object.assign(mesh, { frustumCulled: false })', 'Object.assign(mesh, { frustumCulled })', "Object.assign(mesh, { 'frustumCulled': on })", "Object.assign(mesh, { ['frustum' + 'Culled']: false })", 'Object.assign(mesh, { get frustumCulled() { return false } })',
    "Object.defineProperty(mesh, 'frustumCulled', { value: false })", "Reflect.set(mesh, 'frustumCulled', false)", 'Object.defineProperties(mesh, { frustumCulled: { value: false } })',
    "mesh['frustumCulled'] = false", 'mesh[`frustumCulled`] = false', "mesh['frustum' + 'Culled'] = false", "mesh[`frustum${'Culled'}`] = false", "const key = 'frustumCulled'; mesh[key] = false", "for (const key of ['visible', 'frustumCulled']) mesh[key] = false",
    '[mesh.frustumCulled] = [false]', '({ a: mesh.frustumCulled } = { a: false })', '({ a: mesh.frustumCulled = true } = given)', 'for (mesh.frustumCulled of [false]) run()', '[...mesh.frustumCulled] = given',
    'class Always extends Mesh { frustumCulled = false }', 'class Always extends Mesh { get frustumCulled() { return false } set frustumCulled(on) {} }', 'class Always extends Mesh { constructor() { super(); this.frustumCulled = false } }',
    'batched.perObjectFrustumCulled = false',
  ]) assert.equal(lines(text).length > 0, true, text);
  assert.equal(lines('<mesh frustumCulled={false} />', 'a.jsx').length, 1);
  assert.equal(lines('mesh.frustumCulled = false as boolean', 'a.ts').length, 1);
  assert.equal(lines('{ "object": { "children": [{ "frustumCulled": false }] } }', 'a.json').length, 1);
});

test('켜는 줄과 읽는 줄, 설명은 지나간다', () => {
  for (const text of [
    'mesh.frustumCulled = true', "mesh['frustumCulled'] = true", 'mesh.visible = mesh.frustumCulled = true', 'Object.assign(mesh, { frustumCulled: true })', 'class Seen extends Mesh { frustumCulled = true }',
    'if (!mesh.frustumCulled) report(mesh)', 'const { visible, frustumCulled } = mesh', "const { ['frustumCulled']: culled } = mesh", '({ frustumCulled: seen } = mesh)', "if ('frustumCulled' in mesh) run()", 'const seen = mesh.frustumCulled === false',
    '// mesh.frustumCulled = false', "const note = 'mesh.frustumCulled = false 는 쓰지 않는다'",
  ]) assert.deepEqual(lines(text), [], text);
  assert.deepEqual(lines('<mesh frustumCulled />', 'a.jsx'), []);
  assert.deepEqual(lines('{ "frustumCulled": true }', 'a.json'), []);
});

test('화면 파일 안의 스크립트는 그 파일의 줄 번호로 알린다', () => {
  assert.deepEqual(lines('<p>frustumCulled = false</p>\n<script type="module">\nmesh.frustumCulled = false;\n</script>', 'index.html'), [3]);
});

test('파일과 줄 번호, 까닭, 고치는 법을 함께 알린다', () => {
  const [found] = findBans('game-map/src/a.js', 'run();\n  mesh.frustumCulled = false;');
  assert.deepEqual([found.line, found.column], [2, 3]);
  const text = told([{ file: 'game-map/src/a.js', ...found }]);
  for (const part of ['game-map/src/a.js:2:3', 'false 를 넣습니다', '까닭:', '고치는 법:', 'boundingSphere']) assert.ok(text.includes(part), part);
});

/** 시험용 저장소 하나. */
function repo(t, files) {
  const root = mkdtempSync(join(tmpdir(), 'lq-frustum-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [path, text] of Object.entries(files)) { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text); }
  return root;
}
const off = 'mesh.frustumCulled = false;';

test('네 플랫폼과 치트의 코드를 모두 훑고 시험 파일과 남의 묶음만 뺀다', t => {
  const root = repo(t, Object.fromEntries(['game-map/src/a.js', 'game-map/src/cheat/b.js', 'game-map/tools/film/c.js', 'game-mode/src/d.mjs', 'desktop/tauri/src/e.js', 'ios/host/f.js', 'tauri/web/g.js',
    'game-map/src/a.test.js', 'game-map/node_modules/three/h.js', 'game-map/public/i.js'].map(path => [path, off])));
  assert.deepEqual(scan(root).map(({ file }) => file), ['desktop/tauri/src/e.js', 'game-map/src/a.js', 'game-map/src/cheat/b.js', 'game-map/tools/film/c.js', 'game-mode/src/d.mjs', 'ios/host/f.js', 'tauri/web/g.js']);
  assert.deepEqual(folders, ['game-map', 'game-mode', 'tauri', 'desktop', 'ios']);
  assert.ok(sources().includes('game-map/src/world-real/part-spans.js'));
});

test('vite build 를 바로 불러도 멈추고, 측정용 치트빌드는 목록을 찍고 이어 간다', async t => {
  // 정해 둔 폴더 밖의 코드도 묶음에 들어가면 막힌다. 저장소의 코드에 남은 자리는 여기서 보지 않는다.
  const root = repo(t, { 'index.html': '<script type="module" src="./a.js"></script>', 'a.js': 'const mesh = {}; ' + off + ' document.title = mesh.frustumCulled;' }), said = [];
  const make = cheat => { const { buildStart, ...rest } = drawRules({ cheat }); return build({ root, configFile: false, logLevel: 'silent', build: { write: false }, plugins: [{ ...rest }] }); };
  await assert.rejects(make(false), /a\.js:1:18[\s\S]*고치는 법/);
  t.mock.method(console, 'warn', text => said.push(text));
  await make(true);
  assert.match(said.join('\n'), /a\.js:1:18[\s\S]*이어 갑니다/);
});

test('다 채우면 치트빌드도 막도록 바꾸라고 알린다', () => {
  assert.equal(overdue('frustum', 3, { frustum: false }), undefined);
  assert.match(overdue('frustum', 0, { frustum: false }), /true 로 바꿉니다/);
  assert.equal(overdue('frustum', 0, { frustum: true }), undefined);
});
