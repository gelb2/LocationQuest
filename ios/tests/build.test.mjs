import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ios } from '../../scripts/app-name.mjs';
import { strange } from '../scripts/build.mjs';
import { app, trial } from '../scripts/local.mjs';
import { pinned } from '../scripts/rust.mjs';
import { script } from '../scripts/xcode.mjs';

const landscape = ['UIInterfaceOrientationLandscapeRight', 'UIInterfaceOrientationLandscapeLeft'];
const info = more => ({
  CFBundleIdentifier: ios.app.id, CFBundleDisplayName: ios.app.name, CFBundleShortVersionString: '1.0.71', CFBundleVersion: '1.0.71', MinimumOSVersion: '17.0', UIDeviceFamily: [1, 2], UIStatusBarHidden: true, UIRequiresFullScreen: true,
  UISupportedInterfaceOrientations: landscape, 'UISupportedInterfaceOrientations~ipad': landscape,
  UIApplicationSceneManifest: { UIApplicationSupportsMultipleScenes: false, UISceneConfigurations: { UIWindowSceneSessionRoleApplication: [{ UISceneDelegateClassName: 'TaoSceneDelegate' }] } }, ...more,
});

test('이름, 판, 기기, 방향이 정한 대로인 앱만 받는다', () => {
  assert.deepEqual(strange(info(), app, '1.0.71'), []);
  assert.equal(strange(info(), trial, '1.0.71').length, 2, '시험판은 이름과 번들 ID 가 다르다');
  assert.match(strange(info({ UIDeviceFamily: [1] }), app, '1.0.71')[0], /UIDeviceFamily/);
  assert.match(strange(info({ 'UISupportedInterfaceOrientations~ipad': [...landscape, 'UIInterfaceOrientationPortrait'] }), app, '1.0.71')[0], /~ipad 는 가로/);
});
test('장면의 설정이 비어 있는 앱은 받지 않는다', () => {
  for (const manifest of [undefined, { UIApplicationSupportsMultipleScenes: false }, { UIApplicationSupportsMultipleScenes: false, UISceneConfigurations: {} }]) assert.match(strange(info({ UIApplicationSceneManifest: manifest }), app, '1.0.71')[0], /장면의 설정/);
});
test('정식 앱과 시험판은 만드는 자리와 이름이 겹치지 않는다', () => {
  for (const key of ['id', 'name', 'target', 'work']) assert.notEqual(app[key], trial[key], key);
  assert.match(script('device', '', app), /workspace document "SeoulBreach\.xcodeproj"/);
  assert.match(script('device', ''), /workspace document "SBCheat\.xcodeproj"/);
});
test('Swift 꾸러미는 적힌 모양이 달라도 주소와 커밋이 같으면 같은 것이다', () => {
  const text = readFileSync(new URL('../native/Package.resolved', import.meta.url), 'utf8'), kept = JSON.parse(text);
  assert.equal(pinned(JSON.stringify({ originHash: 'x', ...kept, version: 3 })), pinned(text));
  kept.pins[0].state.revision = '0'.repeat(40);
  assert.notEqual(pinned(JSON.stringify(kept)), pinned(text));
});
