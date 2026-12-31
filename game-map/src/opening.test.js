// 정본: [오프닝](../../design/BATTLE-CANON.md#오프닝)
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';
import { openingText } from './battle/opening/copy.js';
import { showAt } from './battle/opening/phases.js';
import { prepareOpeningView } from './battle/opening/view.js';
import * as timeline from './battle/opening/timeline.js';

const at = path => new URL('./battle/opening/' + path, import.meta.url), read = path => readFile(at(path), 'utf8');
const original = {
  'audio/01_cnn_washington_en_us.mp3': '59699b06fb18412240ee033099f6879bf522364a1c8f1f73ceef7510f6893f5f', 'audio/02_cp24_toronto_1khz_sigloss.mp3': 'a703d208c99f577a115316797232118fa5b6ce5742fe2e40cd6fb288afb4c79c', 'audio/03_ard_tagesschau_de_de.mp3': 'f4b93c114151622d46ab16744bed766354a9fbf5884eb6bd112d9e62ee35d0bb',
  'audio/04_bbc_world_shortwave_en_gb.mp3': '54e3697f7b5f03a9830574c40ce7d49e63598bf932051648f8c621eab5b8615e', 'audio/Twelve_Minutes_Remaining_Opening_94s.mp3': '5656d839f48c0939ab73d606fc1401168a1d7f64dc770b146da1e48e995a82e2',
};

test('음원 다섯 개는 받은 파일과 한 바이트도 다르지 않다', async () => {
  assert.deepEqual((await readdir(at('audio/'))).map(name => 'audio/' + name).sort(), Object.keys(original).sort());
  for (const [path, hash] of Object.entries(original)) assert.equal(createHash('sha256').update(await readFile(at(path))).digest('hex'), hash, path);
});

test('장면은 원본의 시간에 바뀌고 92.74초에 끝난다', () => {
  assert.equal(timeline.T_TOTAL.toFixed(2), '92.74');
  const seen = [], done = new Set();
  let backdrop, spoke = [];
  const nothing = () => {}, marks = Array.from({ length: 12 }, () => ({ classList: { add: nothing } }));
  const it = {
    once(key, work) { if (!done.has(key)) { done.add(key); work(); } }, fx: { hit: nothing },
    sound: { beep: nothing, speak(name) { spoke.push([name, now]); } },
    screen: { marks, backdrop(name) { if (name !== backdrop) seen.push([backdrop = name, now]); }, samaritan: nothing, ticker: nothing, channel: nothing, nodes: nothing, hud: nothing, panel: nothing, lost: nothing, seoul: nothing, end: nothing },
  };
  let now = 0;
  for (let i = 0; i <= timeline.T_TOTAL * 100; i++) { now = i / 100; showAt(now, it); }
  const close = (list, wanted) => { assert.deepEqual(list.map(([name]) => name), wanted.map(([name]) => name)); list.forEach(([name, t], i) => assert.ok(t >= wanted[i][1] && t - wanted[i][1] < .02, `${name} ${t}`)); };
  const { T_CNN_START, T_THERMAL, T_CP24_START, T_ARD_START, T_ARD_RAMSTEIN, T_OVERRIDE, T_BBC_START, T_BBC_FLEET, T_BBC_FIGHTERS, T_BBC_TANKS, T_SEOUL_LOCK } = timeline;
  close(seen, [['pentagon', T_CNN_START], ['na-thermal', T_THERMAL], ['niagara', T_CP24_START], ['ard-frankfurt', T_ARD_START], ['ard-ramstein', T_ARD_RAMSTEIN], [undefined, T_OVERRIDE],
    ['bbc-london', T_BBC_START], ['bbc-fleet', T_BBC_FLEET], ['bbc-fighters', T_BBC_FIGHTERS], ['bbc-tanks', T_BBC_TANKS], ['seoul', T_SEOUL_LOCK]]);
  close(spoke, [['cnn', T_CNN_START], ['cp24', T_CP24_START], ['ard', T_ARD_START], ['bbc', T_BBC_START]]);
  assert.ok(done.has('mk_11') && done.has('end_card'));
});

test('네 언어 모두 방송 넷과 서울 열두 곳의 글이 있고, 티커와 표지에 // 설명이 없다', () => {
  for (const tongue of ['ko', 'en', 'ja', 'de']) {
    const text = openingText(tongue);
    for (const part of [text.tags, text.ticker]) assert.deepEqual(Object.keys(part), ['cnn', 'cp24', 'ard', 'bbc'], tongue);
    assert.equal(text.markers.length, 12, tongue);
    for (const line of Object.values(text.ticker)) assert.ok(line.length > 60 && !line.includes('//'), line);
    assert.ok(!text.markers.some(name => name.includes('//')), tongue);
  }
  assert.ok(!openingText('ko').markers.some(name => /[A-Za-z]/.test(name)));
});

test('음악과 방송의 크기를 서서히 바꾸지 않는다', async () => {
  const sound = await read('sound.js');
  // 신호음(beep)의 꺼짐만 원본에 있다.
  assert.equal(sound.match(/RampToValueAtTime/g).length, 1);
  assert.ok(!/setTargetAtTime|playbackRate|BiquadFilter|Compressor/.test(sound));
  assert.match(sound, /const MUSIC = 0\.75;/);
});

test('지도 페이지의 줄 간격과 단추 모양이 오프닝에 새지 않는다', async () => {
  assert.match(await read('opening.css'), /^:is\(#argos-opening, \[data-opening-standby\]\) \{[^}]*line-height: normal;/m);
  const page = (await Promise.all(['style.css', 'chrome.css'].map(name => readFile(new URL('./' + name, import.meta.url), 'utf8')))).join('\n');
  for (const [, name] of (await read('parts.js')).matchAll(/classList\.toggle\('([\w-]+)'/g)) assert.ok(!new RegExp(`(^|[\\s,>{}])\\.${name}(?![\\w-])`, 'm').test(page), name);
});

test('마지막 제목은 앱의 이름이고, 휴대폰과 태블릿의 가로 화면에서 한 줄에 든다', async () => {
  const [, title] = /class="end-title">([^<]*)</.exec(await read('markup.js'));
  assert.equal(title, 'ARGOS: SEOUL BREACH');
  const [, least, share, most, gap] = /\.end-title \{ font-size: clamp\((\d+)px, ([\d.]+)cqw, (\d+)px\);[^}]*letter-spacing: ([\d.]+)em;/.exec(await read('opening.css')).map(Number);
  // 글자만의 폭(글자 크기의 배수). 애플 시스템 글꼴 Black 은 12.0, 대신 잡힐 수 있는 글꼴 가운데 가장 넓은 Arial Black 은 13.4 다.
  // 가운데에 놓이므로 양옆에 카메라 구멍을 피할 68px 씩을 남긴다.
  for (const [width, side] of [[667, 0], [844, 47], [956, 68], [1133, 0], [1180, 0], [1366, 0], [1920, 0]]) {
    const size = Math.min(most, Math.max(least, width * share / 100)), wide = size * (13.4 + title.length * gap);
    assert.ok(wide < width - 2 * side, `${width}px 화면에서 ${wide.toFixed(0)}px`);
  }
});

test('첫 투입에서 숨겨 둔 오프닝을 다시 만들거나 크기를 읽지 않고 보여 준다', t => {
  const previous = Object.fromEntries(['document', 'window', 'ResizeObserver', 'getComputedStyle'].map(name => [name, globalThis[name]]));
  t.after(() => Object.assign(globalThis, previous));
  let layouts = 0, textWrites = 0, resize, disconnected = false, removed = false;
  let width = 800, height = 400;
  const element = () => {
    let content = '';
    return {
      className: '', style: {}, classList: { toggle() {}, remove() {} },
      get textContent() { return content; },
      set textContent(text) { content = text; textWrites++; },
      querySelector: element,
    };
  };
  const nodes = new Map(), root = {
    id: '', dataset: {}, get clientWidth() { layouts++; return width; },
    get clientHeight() { layouts++; return height; },
    querySelector(id) {
      if (!nodes.has(id)) nodes.set(id, { ...element(), getContext() {}, querySelectorAll: () => Array.from({ length: 12 }, element) });
      return nodes.get(id);
    },
    remove() { removed = true; },
  };
  const chartContexts = [];
  const chart = {
    width: 286, height: 104,
    getContext(type) { chartContexts.push(type); return {}; },
  };
  const stage = { querySelector: id => id === '#ticker-chart' ? chart : null };
  nodes.set('#fx-canvas', { parentElement: stage, getContext() {} });
  nodes.set('#ticker-chart', chart);
  // 글자 쓰기의 부작용을 관찰하는 두 요소는 접근자를 보존한다.
  for (const id of ['#sam-word', '#sam-sub']) nodes.set(id, element());
  let attached;
  globalThis.document = { createElement: () => root, body: { append(node) { attached = node; } } };
  globalThis.window = new EventTarget();
  globalThis.getComputedStyle = () => ({ getPropertyValue: () => '30px' });
  globalThis.ResizeObserver = class {
    constructor(work) { resize = work; }
    observe(node) { assert.equal(node, root); }
    disconnect() { disconnected = true; }
  };

  const pictures = Array.from({ length: 10 }, () => ({ src: './image.jpg' }));
  const view = prepareOpeningView(pictures, 'ja', true);
  const canvas = nodes.get('#fx-canvas');
  assert.equal(attached, root);
  assert.deepEqual([root.id, root.inert, root.lang, root.dataset.openingStandby], ['', true, 'ja', '']);
  assert.deepEqual([canvas.width, canvas.height], [800, 400]);
  assert.deepEqual(chartContexts, ['2d']);

  width = 900;
  height = 450;
  resize();
  assert.deepEqual([canvas.width, canvas.height], [900, 450]);
  const before = [layouts, textWrites];
  view.show();
  showAt(.02, { screen: view.screen, once() {} });
  assert.deepEqual([root.id, root.inert, root.dataset.openingStandby], ['argos-opening', false, undefined]);
  assert.deepEqual([layouts, textWrites], before);
  assert.equal(root.querySelector('#ticker-chart'), chart);
  assert.deepEqual([chart.width, chart.height, chartContexts], [286, 104, ['2d']]);

  view.dispose();
  assert.ok(disconnected && removed);
  window.dispatchEvent(new Event('resize'));
  assert.equal(layouts, before[0]);
});
