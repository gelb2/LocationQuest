// 정본: [앱 이름](../../AGENTS.md#앱-이름)
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { appVariant } from '../../scripts/app-name.mjs';
import { androidArt, androidSizes } from '../../scripts/app-icon/sizes.mjs';
import { webStandaloneMode } from '../../src/shared/server/map-entry.mjs';

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const gradle = read('android/app/build.gradle');
const flavor = name => new RegExp(`\\n        ${name} \\{\\n[^}]*applicationId '([^']+)'\\n\\s*open\\(it, 'https://([^'/]+)'\\)`, 'u').exec(gradle)?.slice(1);

test('두 flavor 의 패키지와 주소는 정한 앱과 그 앱의 한 모드 도메인이다', () => {
  for (const [product, mode] of [['atlas', 'explore'], ['breach', 'battle']]) {
    const [id, host] = flavor(product) ?? [];
    assert.equal(id, appVariant(product, 'prod').id);
    assert.equal(webStandaloneMode(host), mode, host);
  }
  assert.match(gradle, /debug \{\s*applicationIdSuffix '\.dev'/u);
  assert.doesNotMatch(gradle, /ApplicationId'\)|\.example/u);
});

test('판마다 앱 화면의 이름이 있고 아이콘 파일이 밀도마다 있다', () => {
  const label = path => /android:label="([^"]*)"/u.exec(read(`android/app/src/${path}/AndroidManifest.xml`))?.[1];
  assert.equal(label('main'), appVariant('breach', 'prod').title);
  assert.equal(label('atlas'), appVariant('atlas', 'prod').title);
  assert.equal(label('atlasDebug'), appVariant('atlas', 'dev').title);
  assert.equal(label('breachDebug'), appVariant('breach', 'dev').title);
  for (const path of ['atlas', 'atlasDebug', 'breachDebug']) assert.match(read(`android/app/src/${path}/AndroidManifest.xml`), /tools:replace="android:label"/u);
  assert.match(read('android/app/src/main/AndroidManifest.xml'), /android:icon="@mipmap\/ic_launcher"/u);
  assert.match(read('android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml'), /@mipmap\/ic_launcher_art/u);
  for (const product of ['atlas', 'breach']) for (const density of Object.keys(androidSizes)) assert.ok(existsSync(new URL('../../' + androidArt(product, density), import.meta.url)), product + density);
});

test('릴리스 서명은 네 값이 모두 있을 때만 하고 디버그 키를 쓰지 않는다', () => {
  for (const name of ['LQ_ANDROID_KEYSTORE', 'LQ_ANDROID_KEYSTORE_PASSWORD', 'LQ_ANDROID_KEY_ALIAS', 'LQ_ANDROID_KEY_PASSWORD']) assert.ok(gradle.includes(`'${name}'`), name);
  assert.match(gradle, /missing && missing\.size\(\) != signing\.size\(\)\) \{\s*throw/u);
  assert.match(gradle, /release \{\s*if \(!missing\) \{\s*signingConfig signingConfigs\.release/u);
  assert.doesNotMatch(gradle, /signingConfigs\.debug/u);
  assert.match(read('.gitignore'), /^\*\.jks\n\*\.keystore$/mu);
});
