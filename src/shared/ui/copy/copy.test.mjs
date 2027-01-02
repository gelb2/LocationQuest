// 정본: [서비스 화면](../../../../design/UI-CANON.md#서비스-화면)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { browserTongue, tongueKey, tongueNames } from '../tongue.ts';
import de from './de.ts';
import en from './en.ts';
import ja from './ja.ts';

const packs = { en, ja, de };
const hangul = /[가-힣ㄱ-ㅎㅏ-ㅣ]/u;
const source = path => readFileSync(new URL('../../../' + path, import.meta.url), 'utf8');
const json = path => JSON.parse(source(path));
const missing = texts => Object.entries(packs).flatMap(([tongue, pack]) =>
  [...new Set(texts)].filter(text => hangul.test(text) && !Object.hasOwn(pack, text)).map(text => tongue + ': ' + text));

/** 참가자 화면만 있는 파일. 화면에 한국어를 바로 적지 않는다. */
const whole = ['shared/ui/ServiceFrame.tsx', 'app/not-found.tsx', 'app/error.tsx', 'app/licenses/page.tsx',
  'features/quest-mcp/ui/AiGuide.tsx', 'features/quest-mcp/ui/AiConnections.tsx', 'features/quest-mcp/ui/AiHistory.tsx',
  'features/quest-mcp/ui/ConnectAnswer.tsx', 'features/quest-mcp/ui/CopyAddress.tsx', 'features/own-data/ui/CloseAccount.tsx',
  'features/own-data/ui/LocationSetting.tsx', 'entities/account/location-question.tsx', 'features/remove-photos/ui/RemovePhotos.tsx',
  'features/manage-places/ui/PointPicker.tsx'];
/** 운영 화면이나 멈춘 게임 화면의 글이 함께 있는 파일. */
const shared = ['app/account/page.tsx', 'app/account/ai/page.tsx', 'app/account/connect/page.tsx', 'app/account/data/page.tsx',
  'app/runs/[runId]/page.tsx', 'app/places/report/page.tsx', 'features/manage-places/ui/PlaceForm.tsx', 'features/manage-places/ui/PlaceActions.tsx'];

test('세 언어는 열쇠와 자리표시가 같고 한글이 없다', () => {
  const holes = text => (text.match(/\{[A-Z][A-Z0-9]*\}/gu) ?? []).sort();
  for (const [tongue, pack] of Object.entries(packs)) {
    assert.deepEqual(Object.keys(pack).sort(), Object.keys(en).sort(), tongue);
    for (const [key, text] of Object.entries(pack)) {
      assert.ok(text && !hangul.test(text), tongue + ' ' + key);
      assert.deepEqual(holes(text), holes(key), tongue + ' ' + key);
    }
  }
});

test('화면이 옮기는 글은 세 언어에 모두 있다', () => {
  const texts = [];
  for (const file of [...whole, ...shared]) {
    const code = source(file);
    for (const [, text] of code.matchAll(/(?:<Say(?:Title)? text=|<Say(?:Nav|List) label=)"([^"]+)"/gu)) texts.push(text);
    for (const [, inside] of code.matchAll(/<Say(?:Title)? text=\{([^}]+)\}/gu)) for (const [, text] of inside.matchAll(/'([^']+)'/gu)) texts.push(text);
    for (const [, text] of code.matchAll(/(?:\bsay\(|\btold\(|\btext: )'([^']+)'/gu)) texts.push(text);
  }
  assert.ok(texts.length > 180, String(texts.length));
  assert.deepEqual(missing(texts), []);
});

test('상수와 자료에 적어 둔 글도 세 언어에 모두 있다', () => {
  const quoted = (file, pattern) => [...source(file).matchAll(pattern)].map(([, text]) => text);
  const texts = [
    ...quoted('shared/ui/request-problem.ts', /= '([^']+)'/gu),
    ...quoted('shared/ui/too-many.ts', /= '([^']+)'/gu),
    ...quoted('features/quest-mcp/ui/scopes.ts', /(?:': |signupFirst = )'([^']+)'/gu),
    ...quoted('features/quest-mcp/ui/AiGuide.tsx', /const asks = \[([^\]]+)\]/gu).flatMap(list => [...list.matchAll(/'([^']+)'/gu)].map(([, text]) => text)),
    ...quoted('features/manage-places/ui/place-request.ts', /(?:[A-Z_]+: |\? error\.message : )'([^']+)'/gu),
    ...quoted('features/manage-places/contract.ts', /^export const place(?:Operation|State)Label[^{]+(\{[^}]+\})/gmu)
      .flatMap(table => [...table.matchAll(/'([^']+)'/gu)].map(([, text]) => text)),
    ...json('shared/licenses/software.json').map(item => item.use),
    ...[...json('shared/licenses/map.json').data, ...json('shared/licenses/map.json').events, ...json('shared/licenses/seoul-sources.json')].map(item => item.license),
  ];
  assert.ok(texts.length > 50, String(texts.length));
  assert.deepEqual(missing(texts), []);
});

test('참가자 화면만 있는 파일에는 번역을 거치지 않는 한국어가 없다', () => {
  for (const file of whole) {
    const code = source(file).replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$|\{\/\*[\s\S]*?\*\/\}/gmu, '')
      .replace(/<Say(?:Title)?\b[^>]*?text="[^"]*"/gu, '<Say').replace(/export const metadata[^\n]*/u, '');
    const raw = [...code.matchAll(/>([^<>{}'=;()]*[가-힣][^<>{}'=;]*)</gu)].map(([, text]) => text.trim());
    assert.deepEqual(raw, [], file);
  }
});

test('언어를 정하는 규칙과 저장 키가 게임과 같다', () => {
  const game = source('../game-map/src/shared/copy/tongue.js');
  assert.ok(game.includes(`export const key = '${tongueKey}';`));
  assert.ok(game.includes(`export const tongues = { ${Object.entries(tongueNames).map(([name, said]) => `${name}: '${said}'`).join(', ')} };`));
  for (const [saved, languages, want] of [['ja', ['de-DE'], 'ja'], [null, ['de-DE'], 'de'], [null, ['fr-FR', 'ko-KR'], 'ko'], ['xx', ['fr'], 'en']]) {
    assert.equal(browserTongue(saved, languages), want);
  }
});
