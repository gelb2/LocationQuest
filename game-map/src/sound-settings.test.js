// 정본: [소리와 진동](../../design/UI-CANON.md#소리와-진동)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const saved = new Map([['lq-sound', 'off']]);
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) } });
const { mix, setMute } = await import('../../game-mode/src/audio/mix.js');
const { soundRow } = await import('./mapped/sound-settings.js');

test('소리 창은 탐색에서 다른 화면이 끈 소리를 꺼짐으로 보이고, 켜면 두 설정을 함께 켠다', () => {
  assert.deepEqual([soundRow('sfx', false).muted, soundRow('music', false).muted], [true, false]);
  soundRow('sfx', false).toggle();
  assert.deepEqual([saved.get('lq-sound'), mix.sfxMute, soundRow('sfx', false).muted], ['on', false, false]);
  soundRow('sfx', false).toggle();
  assert.deepEqual([mix.sfxMute, soundRow('sfx', false).muted], [true, true]);
  saved.set('lq-sound', 'off');
  soundRow('sfx', false).toggle();
  assert.deepEqual([saved.get('lq-sound'), mix.sfxMute], ['on', false]);
});

test('전투에서는 소리가 나는 대로 켜짐으로 보인다', () => {
  saved.set('lq-sound', 'off'); setMute('sfx', false);
  assert.equal(soundRow('sfx', true).muted, false);
  soundRow('sfx', true).toggle();
  assert.deepEqual([mix.sfxMute, saved.get('lq-sound')], [true, 'off']);
});

test('소리 창은 전투에서만 고른 언어로 적고 탐색에서는 한국어로 적는다', async t => {
  const { speak, turnBoth } = await import('./battle/copy/index.js');
  class Node extends EventTarget {
    dataset = {}; nodes = {}; rows = [];
    setAttribute(name, value) { this[name] = value; }
    getAttribute(name) { return this[name] ?? null; }
    querySelector(name) { return this.nodes[name] ??= new Node(); }
    querySelectorAll(name) {
      if (name === '.sound-row') return this.rows;
      return name === '[data-say]' ? this.said ?? [] : name === '[data-tongue]' && 'tongue' in this.dataset ? [this] : [];
    }
    append() {}
    showModal() { this.open = true; }
  }
  const page = new EventTarget(), dialog = new Node(), body = new Node();
  // 창의 HTML 에서 줄과 이름표만 옮긴다.
  Object.defineProperty(dialog, 'innerHTML', { set(html) {
    this.rows = [...html.matchAll(/data-kind="(\w+)"/g)].map(([, kind]) => Object.assign(new Node(), { dataset: { kind } }));
    this.said = [...html.matchAll(/<(\w+)([^>]*) data-say="([^"]+)"([^>]*)>/g)].map(([, tag, before, say, after]) => {
      const node = Object.assign(new Node(), { dataset: { say, .../ data-both/.test(before + after) && { both: '' } } });
      if (tag === 'label') this.rows.find(row => !row.nodes.label).nodes.label = node;
      return node;
    });
  } });
  const values = { document: { createElement: () => dialog, body, querySelectorAll: name => dialog.querySelectorAll(name) },
    addEventListener: page.addEventListener.bind(page), dispatchEvent: page.dispatchEvent.bind(page) };
  for (const [name, value] of Object.entries(values)) {
    const was = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
    t.after(() => was ? Object.defineProperty(globalThis, name, was) : delete globalThis[name]);
  }
  body.hasAttribute = name => name === 'data-battle' && 'battle' in body.dataset;
  const { openSoundSettings } = await import('./mapped/sound-settings.js');
  const read = () => [...dialog.said.map(node => node.textContent), ...dialog.rows.flatMap(row => [row.nodes.button.textContent, row.nodes.button['aria-label']])];
  const korean = () => read().every(text => /[가-힣]/.test(text));
  try {
    await speak('en');
    openSoundSettings();
    assert.ok(korean() && dialog.lang === 'ko', JSON.stringify(read()));
    body.dataset.battle = 'seoul'; turnBoth();
    assert.ok(read().every(text => text && !/[가-힣]/.test(text)) && dialog.lang === 'en', JSON.stringify(read()));
    delete body.dataset.battle; turnBoth();
    assert.ok(korean() && dialog.lang === 'ko', JSON.stringify(read()));
  } finally { await speak('ko'); }
});

test('전투 화면을 켜고 끌 때 함께 쓰는 창의 글을 다시 적는다', () => {
  const hud = readFileSync(new URL('./battle/hud.js', import.meta.url), 'utf8');
  assert.match(hud, /document\.body\.dataset\.battle = city\.id;\s*turnBoth\(\);/);
  assert.match(hud.slice(hud.indexOf('    hide() {'), hud.indexOf('    destroy()')), /delete document\.body\.dataset\[key\];\s*turnBoth\(\);/);
});
