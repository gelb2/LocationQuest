import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { edition } from '../scripts/editions.mjs';
import { nativeIssues, strange, verifyWeb } from '../scripts/verify-variant.mjs';

const landscape = ['UIInterfaceOrientationLandscapeLeft', 'UIInterfaceOrientationLandscapeRight'];
const versions = { CFBundleShortVersionString: '1.2.3', CFBundleVersion: '1.2.3' };
const scene = { UIApplicationSupportsMultipleScenes: false, UISceneConfigurations: { UIWindowSceneSessionRoleApplication: [{ UISceneDelegateClassName: 'TaoSceneDelegate' }] } };
const infoFor = ({ id, name }) => ({
  ...versions, CFBundleIdentifier: id, CFBundleDisplayName: name, MinimumOSVersion: '17.0', UIDeviceFamily: [1, 2],
  UIStatusBarHidden: true, UIRequiresFullScreen: true, UISupportedInterfaceOrientations: landscape,
  'UISupportedInterfaceOrientations~ipad': landscape, UIApplicationSceneManifest: scene,
});

test('delivered plists use each variant identity, Universal devices, landscape and Tao scenes', () => {
  for (const product of ['atlas', 'breach']) for (const channel of ['prod', 'dev']) {
    const selected = edition(product, channel), info = infoFor(selected);
    assert.deepEqual(strange(info, selected, '1.2.3'), []);
    for (const change of [
      { CFBundleIdentifier: selected.id + '.wrong' }, { CFBundleDisplayName: 'Wrong name' }, { MinimumOSVersion: '16.0' },
      { UIDeviceFamily: [1] }, { UISupportedInterfaceOrientations: landscape.slice(1) },
      { 'UISupportedInterfaceOrientations~ipad': landscape.slice(1) }, { UIApplicationSceneManifest: {} },
    ]) assert.equal(strange({ ...info, ...change }, selected, '1.2.3').length, 1);
  }
});

test('native inspection checks Objective-C classes and the validation-only marker', () => {
  const classes = new Set(['LQTrackpad', 'LQKeyboard']), regular = Buffer.from('/__app/open-page LQTrackpad LQKeyboard');
  assert.deepEqual(nativeIssues(regular, classes), []);
  assert.match(nativeIssues(regular, new Set(['LQKeyboard']))[0], /LQTrackpad/);
  const validation = Buffer.from('LQ_VALIDATION_MARKER');
  assert.match(nativeIssues(validation, classes)[0], /시험판 표식/);
  assert.match(nativeIssues(regular, classes, { validation: true })[0], /시험판 표식/);
  assert.deepEqual(nativeIssues(validation, classes, { validation: true }), []);
});

test('standalone inspection requires the exact Rust variant and rejects validation handlers', () => {
  const classes = new Set(['LQTrackpad', 'LQKeyboard']), marker = 'LQ_VARIANT:atlas:dev:explore';
  const inspect = text => nativeIssues(Buffer.from(text), classes, { marker });
  assert.deepEqual(inspect(`\0${marker}\0`), []);
  for (const wrong of ['LQ_VARIANT:breach:dev:battle', 'LQ_VARIANT:atlas:prod:explore', 'LQ_VARIANT:atlas:dev:battle', `${marker}-old`]) {
    assert.match(inspect(`\0${wrong}\0`)[0], /LQ_VARIANT:atlas:dev:explore/);
  }
  for (const forbidden of ['LQ_VALIDATION_MARKER', '/__app/tell', '/__app/hide']) {
    assert.match(inspect(`\0${marker}\0${forbidden}\0`)[0], /시험판/);
  }
});

const put = (root, name, contents) => {
  const file = join(root, name);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, contents);
};

for (const [mode, modeAssets, opposite] of [
  ['explore', ['seoul-events/map.json', 'seoul-events/reader-directory.json', 'seoul-events/reader-index.json'], 'game-mode/audio/ost/track.ogg'],
  ['battle', ['game-map/battle-prefetch.json', 'game-mode/audio/ost/track.ogg'], 'seoul-events/map.json'],
]) {
  const asset = 'game-map/assets/shared.js';
  const entries = {
    'source.json': '{"version":"1.2.3"}',
    'game-map/tiles/index.json': '{}',
    'game-map/cities/seoul/tiles/index.json': '{}',
    'game-map/home.html': '<!doctype html>',
    'game-map/entry/seoul.webp': 'poster',
    [`game-map/${mode}.html`]: '<!doctype html>',
    ...Object.fromEntries(modeAssets.map(name => [name, name.endsWith('.ogg') ? 'OggS' : '{}'])),
  };

  test(`${mode} delivery matches every staged SHA-256 and rejects extra or opposite-mode files`, t => {
    const folder = mkdtempSync(join(tmpdir(), 'lq-delivery-'));
    t.after(() => rmSync(folder, { recursive: true, force: true }));
    const staged = join(folder, 'staged'), delivered = join(folder, 'delivered');
    for (const [name, contents] of Object.entries(entries)) put(staged, name, contents);
    put(staged, asset, 'export const content = 1;');
    cpSync(staged, delivered, { recursive: true });
    assert.match(verifyWeb(staged, delivered, mode).digest, /^[a-f0-9]{64}$/);
    put(delivered, asset, 'export const content = 2;');
    assert.throws(() => verifyWeb(staged, delivered, mode), /다름.*shared\.js/);
    put(delivered, asset, 'export const content = 1;');
    put(delivered, '.DS_Store', 'surplus');
    assert.throws(() => verifyWeb(staged, delivered, mode), /더 있음.*\.DS_Store/);
    rmSync(join(delivered, '.DS_Store'));
    for (const root of [staged, delivered]) put(root, opposite, 'same bytes in staged and delivered trees');
    assert.throws(() => verifyWeb(staged, delivered, mode), /Files forbidden/);
    for (const root of [staged, delivered]) {
      rmSync(join(root, opposite));
      put(root, asset, 'const value = "__lqCheat";');
    }
    assert.throws(() => verifyWeb(staged, delivered, mode), /cheat-free\.mjs/);
    for (const root of [staged, delivered]) {
      put(root, asset, 'export const content = 1;');
      put(root, 'game-map/home.html', '<script>window.__lqCheat</script>');
    }
    assert.throws(() => verifyWeb(staged, delivered, mode), /cheat-free\.mjs/);
  });

  test(`${mode} requires its assets even if they are missing from staged and delivered folders`, t => {
    const folder = mkdtempSync(join(tmpdir(), 'lq-required-assets-'));
    t.after(() => rmSync(folder, { recursive: true, force: true }));
    const staged = join(folder, 'staged'), delivered = join(folder, 'delivered');
    for (const [name, contents] of Object.entries(entries)) put(staged, name, contents);
    if (mode === 'battle') put(staged, 'game-mode/audio/ost/catalog.json', '{}');
    cpSync(staged, delivered, { recursive: true });
    for (const [name, contents] of Object.entries(entries)) {
      for (const dir of [staged, delivered]) rmSync(join(dir, name));
      assert.throws(() => verifyWeb(staged, delivered, mode), { message: name.endsWith('.ogg') ? /game-mode\/audio\/ost\// : new RegExp(name) });
      for (const dir of [staged, delivered]) put(dir, name, contents);
    }
  });

  test(`${mode} delivery checks the saved manifest even when the two folders match`, t => {
    const folder = mkdtempSync(join(tmpdir(), 'lq-saved-manifest-'));
    t.after(() => rmSync(folder, { recursive: true, force: true }));
    const staged = join(folder, 'staged'), delivered = join(folder, 'delivered'), manifest = join(folder, 'staged-manifest.json');
    for (const [name, contents] of Object.entries(entries)) put(staged, name, contents);
    put(staged, asset, 'export const content = 1;');
    cpSync(staged, delivered, { recursive: true });
    assert.throws(() => verifyWeb(staged, delivered, mode, manifest), /해시 기록이 없습니다/);
    const original = verifyWeb(staged, delivered, mode);
    writeFileSync(manifest, JSON.stringify({ files: original.hashes }));
    assert.equal(verifyWeb(staged, delivered, mode, manifest).digest, original.digest);
    for (const dir of [staged, delivered]) put(dir, asset, 'export const content = 2;');
    assert.throws(() => verifyWeb(staged, delivered, mode, manifest), /준비 단계의 기록/);
    for (const dir of [staged, delivered]) rmSync(join(dir, asset));
    assert.throws(() => verifyWeb(staged, delivered, mode, manifest), /준비 단계의 기록/);
  });
}
