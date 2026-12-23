// 정본: [터치 단추 아이콘](../../design/BATTLE-CANON.md#터치-단추-아이콘)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { icon, iconNames, iconRef, openIcons, optionIcon } from './battle/icons.js';
import { padState, touchPad } from './battle/touch-pad.js';
import { ui as de } from './battle/copy/de.js';
import { ui as en } from './battle/copy/en.js';
import { ui as ja } from './battle/copy/ja.js';

const buttons = [...touchPad.matchAll(/<button([^>]*)>(.*?)<\/button>/g)];

test('그림은 16칸 격자 안의 네모로만 그리고 문서에 한 번 넣는다', t => {
  const added = [];
  const sheet = { document: { getElementById: id => added.find(node => node.id === id), createElement: () => ({}), body: { append: node => added.push(node) } } };
  Object.assign(globalThis, sheet);
  t.after(() => { delete globalThis.document; });
  openIcons(); openIcons();
  assert.equal(added.length, 1);
  const symbols = [...added[0].innerHTML.matchAll(/<symbol id="bi-(\w+)" viewBox="0 0 16 16"><path fill="currentColor" d="([^"]+)"/g)];
  assert.deepEqual(symbols.map(([, name]) => name), iconNames);
  for (const [, name, path] of symbols) {
    assert.match(path, /^(?:M\d+ \d+h\d+v\d+H\d+z)+$/, name);
    for (const [, x, y, w, h, back] of path.matchAll(/M(\d+) (\d+)h(\d+)v(\d+)H(\d+)z/g)) {
      assert.ok(+x + +w <= 16 && +y + +h <= 16 && x === back, name);
    }
  }
});

test('조작 단추에는 글자 대신 그림이 있고 이름은 네 언어에 있다', () => {
  assert.equal(buttons.length, 4);
  for (const [, tag, body] of buttons) {
    const name = tag.match(/data-say-label="([^"]+)"/)[1];
    assert.ok(!/data-say=/.test(tag + body), name + ': 언어를 바꾸면 그림이 지워진다');
    assert.equal(tag.match(/ aria-label="([^"]+)"/)[1], name);
    assert.equal(body.replace(/<[^>]*>/g, ''), '');
    assert.ok(body.includes('<svg'));
    for (const pack of [en, ja, de]) assert.ok(pack[name], name);
  }
  for (const [, used] of touchPad.matchAll(/href="#bi-(\w+)"/g)) assert.ok(iconNames.includes(used), used);
  for (const pack of [en, ja, de]) assert.ok(pack['음악 플레이어']);
});

test('명령 칸과 수동 타격의 그림이 모두 있다', () => {
  for (const label of ['목적지', '사격', '조종', '시점', '전부', '양용', '지상', '공중', '무기별', '자동', '직접', '도시 복구', '열람 기록', '초고도', '전면', '포수', '짧은 길', '중간 길', '긴 길', '큰 지도', '양벌리']) {
    assert.ok(iconNames.includes(optionIcon(label).slice(4)), label);
  }
  for (const strike of ['escortDeploy', 'iffSpoof', 'cruiseSalvo', 'rodsFromGod']) assert.ok(icon(strike).includes(iconRef(strike)) && iconNames.includes(strike));
});

test('장전 막대와 미사일 수는 값이 바뀔 때만 적는다', t => {
  let writes = 0;
  const node = more => ({ attrs: {}, setAttribute(key, value) { this.attrs[key] = value; writes++; }, toggleAttribute(key, on) { this.attrs[key] = on; writes++; }, ...more });
  const bars = [0, 1, 2].map(() => ({ style: { setProperty(key, value) { this[key] = value; writes++; } } }));
  const main = node({ querySelectorAll: () => bars }), pod = node(), missiles = {};
  globalThis.document = { querySelector: selector => selector.includes('main') ? main : pod, getElementById: () => missiles };
  t.after(() => { delete globalThis.document; });
  const draw = padState(), barrels = [{ recoil: 1 }, { recoil: .5 }, { recoil: 0 }];
  draw(barrels, 0);
  assert.deepEqual(bars.map(bar => bar.style['--load']), [0, .5, 1]);
  assert.equal(main.attrs['data-wait'], true);
  assert.deepEqual([missiles.textContent, pod.attrs['data-empty'], pod.attrs['aria-disabled']], [0, true, 'true']);
  const before = writes;
  draw(barrels, 0);
  assert.equal(writes, before);
  // 조금이라도 덜 찬 포신이 있으면 쏠 수 없는 모양을 지킨다.
  barrels[0].recoil = .001; barrels[1].recoil = 0;
  draw(barrels, 2);
  assert.equal(main.attrs['data-wait'], true);
  barrels[0].recoil = 0;
  draw(barrels, 2);
  assert.equal(main.attrs['data-wait'], false);
  assert.deepEqual([missiles.textContent, pod.attrs['data-empty'], pod.attrs['aria-disabled']], [2, false, 'false']);
});

test('데스크톱의 글자와 단축키 안내, 원본 시안의 단추 글자는 남아 있다', () => {
  const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
  assert.ok(read('./battle/hud.js').includes('<kbd>ESC</kbd>'));
  assert.match(read('../../game-mode/src/input/touch.js'), /data-touch="main">주포<[\s\S]*<span>미사일<[\s\S]*>부포<[\s\S]*>자동조준<[\s\S]*>패널</);
});
