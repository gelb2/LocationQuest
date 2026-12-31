import assert from 'node:assert/strict';
import test from 'node:test';
import { backward, judge, misplaced } from './rules.mjs';

const files = {
  'ios/App/AppDelegate.swift': '', 'ios/scripts/device.mjs': "run('xcrun', ['devicectl'])", 'ios/scripts/pack.mjs': "import { visitorAnswer } from '../../verification/cheat/serve.mjs';",
  'android/app/build.gradle': '', 'desktop/tauri/scripts/app.mjs': "import { stage } from '../../../tauri/scripts/stage.mjs'; const cli = '@tauri-apps/cli';", 'desktop/tauri/src/mod.rs': 'include_str!("fullscreen.js")',
  'tauri/src-tauri/tauri.conf.json': '{}', 'tauri/src-tauri/tauri.ios.conf.json': '{}', 'tauri/src-tauri/src/lib.rs': '#[cfg(desktop)]\n#[path = "../../../desktop/tauri/src/mod.rs"]\nmod platform;\n#[cfg(target_os = "ios")]\n#[path = "../../../ios/host/mod.rs"]\nmod platform;',
  'ios/host/mod.rs': '', 'ios/scripts/build.mjs': "import { stage } from '../../tauri/scripts/stage.mjs'; run('cargo', ['rustc'])",
  'game-map/src/main.js': "import './boot.js'; // 안드로이드 크롬과 iOS 사파리",
};
const read = tree => path => tree[path], paths = Object.keys(files);

test('제 폴더에 있는 플랫폼 파일과, 플랫폼 이름만 적은 본체는 지나간다', () => assert.deepEqual(judge(paths, read(files), {}), []));

test('웹 검사 폴더에 섞인 앱 원본, 프로젝트, 기기 대본을 찾는다', () => {
  const mixed = { 'verification/cheat/ios/Sources/App.swift': '', 'verification/cheat/ios/project.yml': '', 'verification/cheat/ios/app.mjs': "run('xcrun', ['devicectl'])", 'verification/trace.mjs': "run('xcrun', ['xctrace', 'record'])", 'verification/cheat/phone.mjs': "join(home, 'Library/Android/sdk/platform-tools/adb')", 'app/build.gradle': '', 'web/src-tauri/main.rs': '', 'scripts/app.mjs': "import cli from '@tauri-apps/cli';", 'desktop/tauri/src-tauri/tauri.conf.json': '{}', 'ios/tauri.ios.conf.json': '{}', 'android/host.rs': '', 'scripts/library.mjs': "run('cargo', ['build'])", 'tauri/main.mm': '' };
  assert.deepEqual(misplaced(Object.keys(mixed), read(mixed)).map(({ path, name }) => name + ' ' + path), ['ios verification/cheat/ios/Sources/App.swift', 'ios verification/cheat/ios/project.yml', 'ios verification/cheat/ios/app.mjs', 'ios verification/trace.mjs', 'android verification/cheat/phone.mjs', 'android app/build.gradle', 'tauri web/src-tauri/main.rs', 'desktop scripts/app.mjs', 'tauri desktop/tauri/src-tauri/tauri.conf.json', 'tauri ios/tauri.ios.conf.json', 'tauri android/host.rs', 'tauri scripts/library.mjs', 'ios tauri/main.mm']);
});

test('본체와 검사가 플랫폼 폴더를 부르면 막고, 플랫폼 폴더가 검사를 부르는 것은 둔다', () => {
  const tree = { 'game-map/src/main.js': "import { say } from '../../ios/WebHost/start.js';", 'verification/run.mjs': "await import('../desktop/tauri/scripts/app.mjs'); new URL('../android/tools/phone.mjs', import.meta.url)", 'ios/scripts/a.mjs': "import x from '../../android/tools/phone.mjs';", 'ios/scripts/pack.mjs': files['ios/scripts/pack.mjs'] };
  assert.deepEqual(backward(Object.keys(tree), read(tree)).map(say => say.split(' ')[0]), ['game-map/src/main.js', 'verification/run.mjs', 'verification/run.mjs', 'ios/scripts/a.mjs']);
});

test('공용 타우리 코드는 맥·윈도와 아이폰 폴더만 부르고, 거꾸로는 제 조건이 붙은 mod 한 줄로만 고른다', () => {
  const lib = 'tauri/src-tauri/src/lib.rs', only = tree => backward(Object.keys(tree), read(tree));
  assert.deepEqual(only({ 'ios/scripts/a.mjs': "import '../../tauri/scripts/stage.mjs'", 'desktop/tauri/scripts/a.mjs': "import '../../../tauri/scripts/stage.mjs'", [lib]: files[lib] }), []);
  for (const tree of [
    { 'game-map/src/a.js': "import '../../tauri/web/records.js'" }, { 'verification/a.mjs': "import '../tauri/scripts/site.mjs'" }, { 'android/tools/a.mjs': "import '../../tauri/scripts/stage.mjs'" },
    { 'tauri/scripts/a.mjs': "import '../../ios/scripts/pack.mjs'" }, { 'ios/host/mod.rs': 'include_str!("../../desktop/tauri/probe/common.js")' }, { [lib]: 'include_str!("../../../ios/host/start.js")' },
    { [lib]: '#[path = "../../../ios/host/mod.rs"]\nmod platform;' }, { [lib]: '#[cfg(desktop)]\n#[path = "../../../ios/host/mod.rs"]\nmod platform;' },
  ]) assert.equal(only(tree).length, 1, JSON.stringify(tree));
});

test('예외는 이유가 살아 있는 동안만 둔다', () => {
  const tree = { 'tools/mask.swift': '' };
  assert.deepEqual(judge(['tools/mask.swift'], read(tree), { 'tools/mask.swift': '도구' }), []);
  assert.match(judge([], read({}), { 'tools/mask.swift': '도구' })[0], /예외 목록에서 지우세요/);
});
