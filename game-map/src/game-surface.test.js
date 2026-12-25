// 정본: [고르기](../../design/UI-CANON.md#고르기), [화면 비용](../../design/BATTLE-CANON.md#화면-비용)
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../../', import.meta.url);
const files = (folder, end) => readdirSync(new URL(folder, root), { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile() && entry.name.endsWith(end) && !entry.name.includes('.test.')).map(entry => entry.parentPath + '/' + entry.name);
const plain = path => readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const code = [...files('game-map/src', '.js'), ...files('game-mode/src', '.js')];
const styles = [...files('game-map/src', '.css'), new URL('game-mode/style.css', root).pathname, ...files('game-mode/src', '.css')];
const battle = styles.filter(path => /\/battle\/|\/timeline\.css|\/music-player\.css|game-mode\/style\.css/.test(path));

const without = (text, pattern, where = '') => { const hit = text.match(pattern); assert.ok(!hit, `${where}: ${hit?.[0]}`); };

test('게임 화면은 시스템 알림창과 선택 줄, 기본 말풍선을 쓰지 않는다', () => {
  assert.ok(code.length > 100);
  for (const path of code) {
    const text = plain(path).replace(/^\s*\/\/.*$/gm, '');
    without(text, /(?<![\w.$])(?:window\.)?(?:alert|confirm|prompt)\((?![^()]*\)\s*\{)/, path);
    without(text, /<select|createElement\('select'\)|node\('select'\)|new Option\(|<datalist|showPicker/, path);
    without(text, /<button[^>]* title=|\b(?:button|play|pace|dial|modeKey|out|remove|key)\.title\s*=/, path);
  }
  for (const page of ['game-map/index.html', 'game-mode/index.html']) without(readFileSync(new URL(page, root), 'utf8'), /<select|<button[^>]* title=/);
  for (const path of styles) without(plain(path).replace(/\[[^\]]*\]/g, ''), /(?<![\w.#-])(?:select|option)(?![\w-])(?=[^{};]*\{)/, path);
});

test('화면만 한 투명한 판, 마스크, 합성 예약을 두지 않는다', () => {
  const css = new Map(battle.map(path => [path, plain(path)]));
  for (const [path, text] of css) without(text, /(?:^|[\s;{])(?:-webkit-)?mask(?:-image)?\s*:|will-change/, path);
  const rules = [...css.values()].flatMap(text => [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)]);
  for (const id of ['#touch-ui', '#battle-display', '#reticle-layer']) {
    const own = rules.filter(([, selector]) => selector.split(',').some(each => each.trim().endsWith(id)));
    assert.ok(own.some(([, , body]) => /display:\s*contents/.test(body)), id);
    for (const [, , body] of own) without(body, /inset\s*:\s*0|display:\s*block/, id);
  }
  const fade = readFileSync(new URL('game-map/src/mapped/mode-fade.js', root), 'utf8');
  assert.match(fade, /veil\.hidden = true;[\s\S]*finally \{ veil\.hidden = true; \}/);
});

test('전투 중 글이 바뀔 때 화면 전체를 다시 찾는 :has() 규칙이 없다', () => {
  const found = [...files('game-map/src', '.css'), ...files('game-mode/src', '.css')].flatMap(path => [...plain(path).matchAll(/([^{},;]*):has\(([^{]*)/g)].map(match => path.split('/').at(-1) + ' ' + match[0].trim()));
  assert.ok(found.length <= 19, found.length + '\n' + found.join('\n'));
  for (const rule of found) without(rule, /(?:body(?!:not\(\[data-battle\]\))[^ ]*|#battle-hud|#battle-display|#battle-log|#battle-hints|html[^ ]*|\.stage):has\((?!> #boot-template)/, rule);
});

test('로그·무전·말풍선은 제 상자 안에서 배치를 끝내고, 휴대폰은 보이는 줄만 그린다', () => {
  const hud = plain(new URL('game-map/src/battle/argos/hud.css', root).pathname), page = plain(new URL('game-map/src/battle/battle.css', root).pathname);
  assert.match(hud, /#battle-log \{[^}]*contain: layout style;/);
  assert.match(hud, /#battle-log > div \{[^}]*overflow: hidden;[^}]*contain: layout paint style;/);
  assert.match(hud, /:is\(#battle-ticker, #argos-talk\) \{ contain: layout style; \}/);
  // 줄 높이와 로그 높이로 센 줄 수가 숨기기 시작하는 줄과 같아야 한다.
  const heights = [...page.matchAll(/--battle-log-height: (\d+)px;/g)].map(match => Number(match[1])).filter(height => height < 100);
  const lines = [...page.matchAll(/\[data-device=phone\] #battle-log \{ line-height: (\d+)px; \}/g)].map(match => Number(match[1]));
  const hidden = [...page.matchAll(/\[data-device=phone\] #battle-log > div > div:nth-last-child\(n\+(\d+)\) \{ display: none; \}/g)].map(match => Number(match[1]));
  assert.deepEqual(heights, [85, 56]);
  assert.deepEqual(hidden, heights.map((height, i) => height / lines[i] + 1));
});

test('손가락 화면에서는 감춘 탄약 칸에 적지 않는다', () => {
  const hud = readFileSync(new URL('game-map/src/battle/hud.js', root), 'utf8');
  assert.match(hud, /if \(document\.body\.dataset\.input === 'touch'\) return pad\(barrels, late\.podMissileGauge\);/);
});
