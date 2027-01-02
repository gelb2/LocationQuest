// 정본: [앱 이름](../../../AGENTS.md#앱-이름)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { desktop } from '../../../scripts/app-name.mjs';
import { edition, environment, options, profile } from '../scripts/editions.mjs';

const read = path => readFileSync(new URL('../../../' + path, import.meta.url), 'utf8');
const conf = JSON.parse(read('tauri/src-tauri/tauri.conf.json'));
/** 타우리의 --config 는 JSON Merge Patch 다. */
const merge = (base, patch) => {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return patch;
  const out = { ...base && typeof base === 'object' && !Array.isArray(base) ? base : {} };
  for (const [key, value] of Object.entries(patch)) if (value === null) delete out[key]; else out[key] = merge(out[key], value);
  return out;
};

test('독립 앱 네 개는 이름, 번들 ID, 모드, 표식, 웹 폴더가 각각 정한 것이다', () => {
  const wanted = [
    ['atlas', 'prod', 'Seoul Atlas', 'Seoul Atlas', 'studio.sass.argos.seoulatlas', 'explore'],
    ['atlas', 'dev', 'Seoul Atlas Dev', 'Seoul Atlas Dev', 'studio.sass.argos.seoulatlas.dev', 'explore'],
    ['breach', 'prod', 'ARGOS Seoul Breach', 'ARGOS: Seoul Breach', 'studio.sass.argos.seoulbreach', 'battle'],
    ['breach', 'dev', 'ARGOS Seoul Breach Dev', 'ARGOS: Seoul Breach Dev', 'studio.sass.argos.seoulbreach.dev', 'battle'],
  ];
  for (const [product, channel, name, title, id, mode] of wanted) {
    const got = edition('/repo', product, channel);
    assert.deepEqual([got.name, got.title, got.id, got.mode, got.marker], [name, title, id, mode, `LQ_VARIANT:${product}:${channel}:${mode}`]);
    assert.equal(got.web, join('/repo/.local-data/tauri/variants', product, channel, 'web'));
  }
});

test('제품과 판은 함께 적고 치트판, 측정판, 샌드박스와 섞지 않는다', () => {
  assert.deepEqual(options(['--product=atlas', '--channel=dev', '--built']), { cheat: false, measure: false, built: true, windows: false, sandbox: false, product: 'atlas', channel: 'dev' });
  assert.equal(options(['cheat', '--windows']).product, undefined);
  for (const other of ['cheat', 'measure', '--sandbox']) assert.throws(() => options(['--product=breach', '--channel=prod', other]), /독립 앱에는/, other);
  for (const args of [['--product=atlas'], ['--channel=dev']]) assert.throws(() => options(args), /함께 씁니다/);
  assert.throws(() => options(['--product=other', '--channel=dev']), /Unknown/);
  assert.throws(() => options(['--product=atlas', '--channel=']), /Unknown/);
  assert.throws(() => options(['--product=atlas', '--product=breach', '--channel=dev']), /한 번만/);
  assert.throws(() => options(['cheat', 'measure']), /따로/);
  assert.throws(() => options(['--typo']), /모르는 인수/);
});

test('독립 앱의 설정은 창 전체를 넘기고 웹 폴더만 바꾸며 Atlas 만 아이콘을 바꾼다', () => {
  for (const product of ['atlas', 'breach']) for (const channel of ['dev', 'prod']) {
    const variant = edition('/repo', product, channel);
    const merged = merge(conf, profile({ version: '1.0.74', identity: variant, info: '/i.plist', variant, windows: conf.app.windows }));
    assert.deepEqual([merged.productName, merged.mainBinaryName, merged.identifier, merged.version], [variant.name, variant.name, variant.id, '1.0.74']);
    assert.deepEqual(merged.app.windows, [{ ...conf.app.windows[0], title: variant.title }]);
    assert.deepEqual(merged.bundle.resources, { [`../../.local-data/tauri/variants/${product}/${channel}/web/`]: 'web/' });
    assert.deepEqual(merged.bundle.icon, product === 'atlas' ? ['icons/atlas/32x32.png', 'icons/atlas/icon.icns', 'icons/atlas/icon.ico'] : conf.bundle.icon);
    assert.equal(merged.bundle.macOS.signingIdentity, '-');
    for (const icon of merged.bundle.icon) assert.ok(readFileSync(new URL('../../../tauri/src-tauri/' + icon, import.meta.url)).length, icon);
    const signed = merge(conf, profile({ version: '1', identity: variant, info: '/i', variant, windows: conf.app.windows, signingIdentity: 'Developer ID' }));
    assert.equal(signed.bundle.macOS.signingIdentity, 'Developer ID');
  }
});

test('통합 앱의 설정은 전과 같고 서명 값을 따르지 않는다', () => {
  for (const flags of [{}, { sandbox: true }, { cheat: true }, { measure: true }]) {
    const identity = desktop(flags);
    assert.deepEqual(profile({ version: '1.0.74', identity, info: '/i.plist', sandbox: flags.sandbox, signingIdentity: 'Developer ID' }),
      { version: '1.0.74', productName: identity.name, identifier: identity.id, bundle: { macOS: { infoPlist: '/i.plist', ...flags.sandbox && { entitlements: 'Entitlements.plist' } } } });
  }
});

test('물려받은 진입 모드는 통합 앱에 새지 않는다', () => {
  const inherited = { PATH: '/bin', LQ_ENTRY_MODE: 'explore', LQ_VARIANT_MARKER: 'old' };
  assert.deepEqual(environment(inherited), { PATH: '/bin' });
  assert.deepEqual(environment(inherited, edition('/repo', 'breach', 'prod')), { PATH: '/bin', LQ_ENTRY_MODE: 'battle', LQ_VARIANT_MARKER: 'LQ_VARIANT:breach:prod:battle' });
  assert.equal(inherited.LQ_ENTRY_MODE, 'explore');
});
