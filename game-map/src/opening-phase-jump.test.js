// 정본: [오프닝](../../design/BATTLE-CANON.md#오프닝)
import assert from 'node:assert/strict';
import test from 'node:test';
import { openDocument } from '../../verification/explore-page/dom.mjs';
import { openingText } from './battle/opening/copy.js';
import { markup } from './battle/opening/markup.js';
import { openingParts } from './battle/opening/parts.js';
import { showAt } from './battle/opening/phases.js';
import {
  T_ARD_RAMSTEIN, T_ARD_START, T_BBC_FIGHTERS, T_BBC_FLEET, T_BBC_START, T_BBC_TANKS,
  T_CNN_START, T_CP24_START, T_END_CARD, T_OVERRIDE, T_SEOUL_LOCK, T_SIGNAL_LOSS, T_THERMAL,
} from './battle/opening/timeline.js';

const seoulMarks = T_SEOUL_LOCK + 0.55;
const frames = [
  0, T_CNN_START, T_THERMAL, T_CP24_START, T_SIGNAL_LOSS, T_ARD_START, T_ARD_RAMSTEIN,
  T_OVERRIDE, T_BBC_START, T_BBC_FLEET, T_BBC_FIGHTERS, T_BBC_TANKS, T_SEOUL_LOCK, seoulMarks, T_END_CARD,
];
const copy = openingText('en');

function opening(doc) {
  const root = doc.createElement('div');
  root.innerHTML = markup;
  const screen = openingParts(root, copy, Array.from({ length: 10 }, (_, i) => ({ src: `shot-${i}` })), true);
  const done = new Set(), voices = [];
  const playback = {
    screen,
    fx: { hit() {} },
    sound: { beep() {}, speak: name => voices.push(name) },
    once(key, work) {
      if (done.has(key)) return;
      done.add(key);
      work();
    },
  };
  const find = selector => root.querySelector(selector);
  const visible = selector => find(selector).classList.contains('visible');
  const words = (...selectors) => selectors.map(selector => find(selector).textContent);
  return {
    voices,
    at(time) {
      showAt(time, playback);
      return {
        hud: visible('#hud-top') ? words('#hud-ch', '#hud-coords') : null,
        panel: visible('#node-panel') ? words('#np-head', '#np-rows') : null,
        ticker: visible('#ticker-wrap') ? words('#tk-tag', '#tk-ch', '#tk-body') : null,
        central: visible('#samaritan') ? words('#sam-word', '#sam-sub') : null,
        signalLost: visible('#smpte'),
        markers: visible('#seoul-markers') ? screen.marks
          .filter(mark => mark.classList.contains('locked'))
          .map(mark => mark.querySelector('.marker-label').textContent) : null,
        end: visible('#end-card') ? find('.end-title').textContent : null,
      };
    },
  };
}

test('시계가 앞 장면을 건너뛰어도 도착 장면에 표시되는 글과 표지는 같다', t => {
  const doc = openDocument('<html><body></body></html>');
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { configurable: true, value: doc });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'document', previous);
    else delete globalThis.document;
  });

  const normal = opening(doc);
  const played = new Map(frames.map(time => [time, normal.at(time)]));
  for (const [time, channel] of [[T_CP24_START, 'cp24'], [T_ARD_START, 'ard'], [T_BBC_FLEET, 'bbc']]) {
    const view = played.get(time);
    assert.ok(view.hud && view.panel);
    assert.deepEqual(view.ticker, [copy.tags[channel], channel.toUpperCase(), copy.ticker[channel]]);
    assert.equal(view.central, null);
    assert.equal(view.signalLost, false);
  }
  assert.ok(played.get(0).central);
  const interrupted = played.get(T_SIGNAL_LOSS);
  assert.ok(interrupted.signalLost);
  assert.equal(interrupted.ticker, null);
  assert.equal(interrupted.panel, null);
  assert.deepEqual(played.get(T_OVERRIDE), {
    hud: null, panel: null, ticker: null,
    central: ['SEARCH RESULT: 0 MATCHES', 'NORTH AMERICA // CENTRAL EUROPE'],
    signalLost: false, markers: null, end: null,
  });
  const seoul = played.get(seoulMarks);
  assert.equal(seoul.hud[0], 'ARGOS // SEOUL METROPOLITAN LOCK (12 NODES)');
  assert.equal(seoul.panel, null);
  assert.equal(seoul.ticker, null);
  assert.equal(seoul.central, null);
  assert.equal(seoul.signalLost, false);
  assert.deepEqual(seoul.markers, copy.markers.slice(0, 2));
  assert.deepEqual(played.get(T_END_CARD).markers, copy.markers);
  assert.equal(played.get(T_END_CARD).end, 'ARGOS: SEOUL BREACH');

  for (const [from, to, voices] of [
    [0, T_CP24_START, ['cp24']],
    [0, T_SIGNAL_LOSS, ['cp24']],
    [0, T_ARD_START, ['ard']],
    [T_SIGNAL_LOSS, T_OVERRIDE, []],
    [T_SIGNAL_LOSS, T_BBC_FLEET, ['bbc']],
    [T_SIGNAL_LOSS, T_END_CARD, []],
    [T_OVERRIDE, seoulMarks, []],
  ]) {
    const skipped = opening(doc);
    for (const time of frames) {
      if (time > from) break;
      skipped.at(time);
    }
    const heard = skipped.voices.length;
    const jump = `${from}초 → ${to}초`;
    assert.deepEqual(skipped.at(to), played.get(to), jump);
    assert.deepEqual(skipped.voices.slice(heard), voices, jump);
  }
});
