// 정본: [소리와 진동](../../design/UI-CANON.md#소리와-진동)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test, { after } from 'node:test';

const param = () => ({ value: 1, cancelScheduledValues() {}, setTargetAtTime() {}, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} });
const node = () => ({ connect: to => to, disconnect() {}, start() {}, stop() {}, gain: param(), frequency: param(), Q: param(), pan: param() });
class Element extends EventTarget {
  dataset = {}; attributes = {}; children = [];
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  hasAttribute(name) { return name in this.attributes; }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  cloneNode() { return this; }
}
const saved = new Map(), watchers = [], scene = new Element(), light = new Element(), body = new Element(), devices = [], heard = [];
let made = 0;
const window = new EventTarget();
window.AudioContext = class {
  state = 'running'; currentTime = 0; sampleRate = 48000; destination = node();
  constructor() { devices.push(this); }
  resume() { this.state = 'running'; } suspend() { this.state = 'suspended'; }
  createBuffer(_, length) { made++; return { getChannelData: () => new Float32Array(length) }; }
};
for (const name of ['createGain', 'createBiquadFilter', 'createStereoPanner', 'createOscillator', 'createBufferSource']) window.AudioContext.prototype[name] = node;
Object.assign(globalThis, {
  window, addEventListener: window.addEventListener.bind(window), location: { search: '?city=seoul&view=3d' },
  matchMedia: () => Object.assign(new EventTarget(), { matches: false }),
  AudioBuffer: class { getChannelData() { return new Float32Array(8); } },
  MutationObserver: class { constructor(run) { this.run = run; } observe(target, { attributeFilter }) { watchers.push({ target, names: attributeFilter, run: this.run }); } },
  document: Object.assign(new EventTarget(), { body, hidden: false, getElementById: id => ({ scene, light })[id], querySelector: () => null,
    createElement: () => new Element(), createElementNS: () => new Element() }),
});
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) } });
window.addEventListener('lq:cue', ({ detail }) => heard.push(detail.region));
const settle = () => new Promise(done => setTimeout(done, 5));
/** 지도가 속성을 바꾸고, 그 속성을 보는 쪽에 알린다. */
function change(target, name, value) {
  if (name.startsWith('data-')) target.dataset[name.slice(5)] = value; else target.setAttribute(name, value);
  for (const each of watchers) if (each.target === target && each.names.includes(name)) each.run();
}
const press = () => window.dispatchEvent(new Event('pointerdown'));
globalThis.CustomEvent ??= class extends Event { constructor(type, { detail }) { super(type); this.detail = detail; } };

saved.set('lq-sound', 'off');
// 배경음을 예약하는 타이머를 멈춘다.
after(() => setExploreSound(false));
const { mix, exploreSound, setExploreSound } = await import('../../game-mode/src/audio/mix.js');
const { mountAmbience } = await import('./sound/ambience.js');
const { prepareAmbience } = await import('./sound/ambience-synth.js');
prepareAmbience();
mountAmbience();

test('다른 화면에서 끈 소리를 지도의 소리 창에서 켜면 배경음이 바로 난다', async () => {
  change(scene, 'data-mode', '3d'); change(scene, 'data-region', 'songjeong');
  change(light, 'data-time', 'day');
  window.dispatchEvent(new Event('load')); await settle();
  press(); await settle();
  assert.deepEqual([exploreSound(), heard.length, devices.length], [false, 0, 0]);
  setExploreSound(true); await settle();
  assert.deepEqual([saved.get('lq-sound'), exploreSound(), heard], ['on', true, ['songjeong']]);
  // 켜고 끄는 값은 전투와 음악의 음량을 건드리지 않는다.
  assert.deepEqual([mix.sfx, mix.sfxMute, mix.music, mix.musicMute], [1, false, .8, false]);
  assert.equal(devices.length, 1);
});

test('바람의 표본은 누르기 전에 만들어 두어 첫 소리가 다시 만들지 않는다', () => {
  assert.equal(made, 0);
  const source = readFileSync(new URL('./sound/ambience.js', import.meta.url), 'utf8');
  assert.match(source, /^import .* from '\.\/ambience-synth\.js';$/m, '누를 때 받지 않는다');
  assert.ok(!/import\(/.test(source));
  assert.match(readFileSync(new URL('./explore/page.js', import.meta.url), 'utf8'), /const preload = .*prepareMapAmbience\(\)/);
});

test('구역을 옮기면 시간대가 그대로여도 배경음이 그 구역의 것으로 바뀐다', () => {
  heard.length = 0;
  change(scene, 'data-region', 'gyeongan');
  change(scene, 'data-region', 'namhansanseong');
  change(scene, 'data-region', 'namhansanseong');
  assert.deepEqual(heard, ['gyeongan', 'namhansanseong']);
});

test('탐색 로딩 막이 덮이면 배경음이 멈추고 걷히면 이어진다', async t => {
  let stopped = 0;
  const told = () => { for (const each of watchers) if (each.target === body) each.run(); };
  const create = window.AudioContext.prototype.createBufferSource;
  t.after(() => { window.AudioContext.prototype.createBufferSource = create; delete body.attributes['data-boot']; });
  window.AudioContext.prototype.createBufferSource = () => ({ ...create(), loop: true, stop() { stopped++; } });
  change(scene, 'data-region', 'gyeongan');
  // 소리를 만들며 예약한 끝은 세지 않는다.
  heard.length = stopped = 0;
  body.setAttribute('data-boot', ''); told();
  assert.ok(stopped > 0, '지도를 닫지 않아도 멈춘다');
  change(scene, 'data-region', 'songjeong');
  assert.deepEqual(heard, [], '첫 화면에서는 새로 켜지 않는다');
  delete body.attributes['data-boot'];
  told(); await settle();
  assert.deepEqual(heard, ['songjeong']);
  change(scene, 'data-region', 'namhansanseong');
});

test('보는 곳의 물과 날씨가 바뀌면 배경음이 다시 시작한다', () => {
  heard.length = 0;
  change(scene, 'data-water', 'river');
  change(scene, 'data-water', 'river');
  change(scene, 'data-sky', 'rain');
  assert.deepEqual(heard, ['namhansanseong', 'namhansanseong']);
  delete scene.dataset.water;
  delete scene.dataset.sky;
});

test('지도는 구역을 정하거나 옮길 때마다 배경음이 보는 자리에 이름을 적는다', () => {
  const source = readFileSync(new URL('./explore/places/regions.js', import.meta.url), 'utf8');
  assert.match(source.match(/function show\(\) \{[\s\S]*?\n  \}/)[0], /host\.dataset\.region = region\.id/);
});

test('장치를 새로 만들면 배경음이 새 장치에서 이어진다', async t => {
  let ms = 0;
  t.mock.method(performance, 'now', () => ms);
  const old = devices.at(-1), count = devices.length;
  old.currentTime = 1;
  old.state = 'interrupted';
  old.resume = () => Promise.reject(new Error('InvalidStateError'));
  press();
  ms = 1100;
  heard.length = 0;
  press(); await settle();
  assert.equal(devices.length, count + 1);
  assert.deepEqual(heard, ['namhansanseong']);
});
