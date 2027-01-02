import assert from 'node:assert/strict';
import test from 'node:test';
import { desktop, file, id, ios, iosVariant, named, service, title } from '../../scripts/app-name.mjs';
import { inside, judge, judgeIosVariants, places } from './rules.mjs';

const conf = { productName: file, mainBinaryName: file, identifier: id, app: { windows: [{ title }] } };
const good = {
  'tauri/src-tauri/tauri.conf.json': JSON.stringify(conf),
  'tauri/src-tauri/tauri.validation.conf.json': '{"bundle":{}}',
  'tauri/shell/index.html': `<title>${title}</title>\n<meta name="locationquest-prd" content="../../PRD.md">`,
  'desktop/tauri/src/mod.rs': 'const FORMER: &str = "com.gelb2.locationquest";',
  'desktop/tauri/package.json': '{ "name": "locationquest-desktop" }',
  'ios/native/project.yml': '        CFBundleDisplayName: ${LQ_APP_NAME}\n        PRODUCT_BUNDLE_IDENTIFIER: ${LQ_APP_ID}\n',
  'ios/native/application.yml': '        CFBundleDisplayName: $(LQ_DISPLAY_NAME)\n        CFBundleIdentifier: $(PRODUCT_BUNDLE_IDENTIFIER)\n',
  'tauri/src-tauri/tauri.ios.conf.json': JSON.stringify({ app: { windows: [{ title }] } }),
  'android/app/src/main/AndroidManifest.xml': `<application android:label="${title}">`,
  'android/app/build.gradle': `gradleProperty('locationQuestOrigin')\n    productFlavors {\n        atlas {\n            applicationId 'studio.sass.argos.seoulatlas'\n        }\n        breach {\n            applicationId '${id}'\n        }\n    }\n    applicationIdSuffix '.dev'\nnamespace 'app.locationquest.android'`,
  'android/app/src/atlas/AndroidManifest.xml': '<application android:label="Seoul Atlas" />',
  'android/app/src/atlasDebug/AndroidManifest.xml': '<application android:label="Seoul Atlas Dev" />',
  'android/app/src/breachDebug/AndroidManifest.xml': `<application android:label="${title} Dev" />`,
  'android/settings.gradle': "rootProject.name = 'LocationQuestAndroid'",
  'game-map/src/battle/opening/markup.js': '<div class="end-title">ARGOS: SEOUL BREACH</div>',
  'game-map/src/boot.inc': '<h1 id="boot-title">LocationQuest</h1>',
  'game-map/src/visits.test.js': "'https://location quest.example'",
  'ios/README.md': '[LocationQuest PRD](../PRD.md)',
};
const run = (tree, options) => judge(Object.keys(tree), path => tree[path], options);

test('모든 자리가 한 곳의 값과 같고 내부 이름만 남아 있으면 지나간다', () => assert.deepEqual(run(good), []));

test('밖에 보이는 자리마다 앞 이름으로 돌아가면 그 자리를 알린다', () => {
  const back = (path, from, to) => run({ ...good, [path]: good[path].replace(from, to) }).filter(error => error.startsWith(path));
  for (const [path, from, to] of [
    ['tauri/src-tauri/tauri.conf.json', `"productName":"${file}"`, '"productName":"LocationQuest"'],
    ['tauri/src-tauri/tauri.conf.json', `"identifier":"${id}"`, '"identifier":"com.gelb2.locationquest"'],
    ['tauri/src-tauri/tauri.conf.json', `"title":"${title}"`, '"title":"LocationQuest"'],
    ['tauri/src-tauri/tauri.conf.json', `"productName":"${file}"`, `"productName":"${title}"`],
    ['tauri/src-tauri/tauri.validation.conf.json', '{', '{"identifier":"com.gelb2.locationquest.validation",'],
    ['tauri/shell/index.html', title, 'LocationQuest'],
    ['tauri/src-tauri/tauri.ios.conf.json', `"title":"${title}"`, '"title":"LocationQuest"'],
    ['tauri/src-tauri/tauri.ios.conf.json', '{', '{"identifier":"studio.sass.argos",'],
    ['ios/native/project.yml', '${LQ_APP_ID}', 'com.gelb2.locationquest.validation'],
    ['ios/native/project.yml', '${LQ_APP_NAME}', 'LQ 치트'],
    ['ios/native/application.yml', '$(PRODUCT_BUNDLE_IDENTIFIER)', id],
    ['ios/native/application.yml', '$(LQ_DISPLAY_NAME)', 'Seoul Breach'],
    ['android/app/src/main/AndroidManifest.xml', title, 'LocationQuest'],
    ['android/app/build.gradle', id, 'app.locationquest.preview'],
    ['android/app/build.gradle', 'studio.sass.argos.seoulatlas', 'studio.sass.argos.atlas'],
    ['android/app/build.gradle', "'.dev'", "'.debug'"],
    ['android/app/src/atlas/AndroidManifest.xml', 'Seoul Atlas', 'LocationQuest'],
    ['android/app/src/atlasDebug/AndroidManifest.xml', ' Dev', ''],
    ['android/app/src/breachDebug/AndroidManifest.xml', ' Dev', ''],
    ['game-map/src/battle/opening/markup.js', 'ARGOS: SEOUL BREACH', 'LOCATIONQUEST'],
  ]) assert.ok(back(path, from, to).length, path + ' ' + to);
});

test('앱 폴더의 새 파일에 적은 웹 서비스의 이름과, 묶을 때 바뀌지 않는 꼴을 찾는다', () => {
  assert.match(run({ ...good, 'ios/App/About.swift': 'let name = "Location Quest"' }).join(), /About\.swift:1 앱에 웹 서비스의 이름/);
  assert.match(run({ ...good, 'desktop/tauri/src/mod.rs': good['desktop/tauri/src/mod.rs'] + '\n.expect("LocationQuest 창")' }).join(), /mod\.rs:2/);
  assert.match(run({ ...good, 'game-map/src/battle/pause.js': 'LOCATION QUEST' }).join(), /pause\.js:1 앱을 묶을 때 바뀌지 않는/);
});

test('파일이 없거나 쓰지 않는 허용이 남으면 알린다', () => {
  const { 'android/settings.gradle': _, ...less } = good;
  assert.deepEqual(run(less), ['android/settings.gradle 에 LocationQuestAndroid 가 없습니다. 허용 목록에서 지우세요.']);
  const { 'ios/native/project.yml': __, ...none } = good;
  assert.equal(run(none).filter(error => error.includes('(파일 없음)')).length, 2);
  assert.ok(places.length && inside.every(([, , why]) => why));
});

test('판의 이름과 번들 ID가 같은 뿌리에서 나오고, 검사 코드가 보는 끝 이름을 지킨다', () => {
  assert.deepEqual(desktop(), { name: 'ARGOS Seoul Breach', title: 'ARGOS: Seoul Breach', id: 'studio.sass.argos.seoulbreach' });
  assert.deepEqual(desktop({ cheat: true }), { name: 'ARGOS Seoul Breach Validation', title: 'ARGOS: Seoul Breach Validation', id: id + '.validation' });
  assert.deepEqual(desktop({ measure: true }), { name: 'ARGOS Seoul Breach Measure', title: 'ARGOS: Seoul Breach Measure', id: id + '.validation' });
  assert.equal(desktop({ sandbox: true }).id, id + '.sandbox');
  assert.deepEqual(desktop({ sandbox: true, measure: true }), { name: 'ARGOS Seoul Breach Sandbox Measure', title: 'ARGOS: Seoul Breach Sandbox Measure', id: id + '.sandbox.validation' });
  for (const each of [{}, { cheat: true }, { measure: true }, { sandbox: true, measure: true }]) assert.ok(!/[/\\:*?"<>|]/.test(desktop(each).name));
  assert.deepEqual(ios, { app: { name: 'Seoul Breach', id }, trial: { name: 'SB 치트', id: id + '.validation' } });
});

test('화면 글의 이름만 바꾸고, 바꿀 것이 없는 파일과 지도 자료는 받은 바이트를 그대로 돌려준다', () => {
  const page = Buffer.from(`<h1>${service}</h1><p>${service} · 서울</p><a href="https://locationquest.example">`), data = Buffer.from(`"${service}"`), plain = Buffer.from('let a=1');
  assert.equal(named('home.html', page).toString(), `<h1>${title}</h1><p>${title} · 서울</p><a href="https://locationquest.example">`);
  assert.equal(named('a.json', data), data);
  assert.equal(named('a.js', plain), plain);
});

test('독립 앱의 이름과 설치 ID 네 쌍을 검사하고 각 화면에 선택한 이름을 넣는다', () => {
  assert.deepEqual(judgeIosVariants(), []);
  assert.match(judgeIosVariants((product, channel) => product === 'atlas' && channel === 'dev' ? iosVariant('atlas', 'prod') : iosVariant(product, channel)).join(), /atlas\/dev.*Seoul Atlas Dev/u);
  for (const path of ['game-map/explore.html', 'game-map/battle.html']) {
    assert.match(run({ ...good, [path]: 'LOCATION QUEST' }).join(), /앱을 묶을 때 바뀌지 않는/u);
  }
  for (const product of ['atlas', 'breach']) for (const channel of ['dev', 'prod']) {
    const { name } = iosVariant(product, channel);
    assert.equal(named('manifest.webmanifest', Buffer.from(`{"name":"${service}"}`), name).toString(), `{"name":"${name}"}`);
  }
});
