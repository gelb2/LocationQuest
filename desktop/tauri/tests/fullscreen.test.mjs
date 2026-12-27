import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { checkDesktop } from '../scripts/desktop.mjs';

test('F11, Alt+Enter만 창 크기를 바꾸며 자동 반복과 응답 대기 중 중복 입력을 흘린다', async () => {
  const received = [], handlers = {};
  runInNewContext(readFileSync(new URL('../web/fullscreen.js', import.meta.url), 'utf8'), {
    addEventListener(key, handler) { handlers[key] = handler; },
    async fetch(path, { method }) { received.push([path, method]); return { ok: true }; },
  });
  const send = (key, extra = {}) => handlers.keydown({ key, ...extra, preventDefault() {}, stopPropagation() {} });
  for (const extra of [{ repeat: true }, { ctrlKey: true }, { isComposing: true }, { metaKey: true }, { shiftKey: true }]) await send('F11', extra);
  await send('Enter');
  await send('Escape');
  assert.deepEqual(received, []);
  await Promise.all([send('F11'), send('F11')]);
  await send('Enter', { altKey: true });
  assert.deepEqual(received, [['/__desktop/fullscreen', 'POST'], ['/__desktop/fullscreen', 'POST']]);
});


test('맥의 창 모드와 여백, 앱에서 읽는 곡 이름과 순서가 모두 맞아야 한다', () => {
  const tracks = [{ title: 'A', audio: 'A.m4a' }, { title: 'B', videoId: 'B' }, { title: 'C', audio: 'C.m4a' }];
  const events = [true, false, true].flatMap(fullscreen => {
    const size = fullscreen ? [1920, 1080] : [1600, 900];
    return [{ event: 'frame', fullscreen, inner: size.map(n => n * 2), layout: size, webview: [0, 0, ...size], edge: [0, 0, 0, 0] },
      { event: 'desktop', size, scale: 2 }];
  });
  const music = { event: 'player', file: true, external: false, tracks: ['A', 'C'] };
  events.push(music);
  const inspect = () => checkDesktop(events, tracks, true);
  inspect();
  assert.throws(() => checkDesktop(events.slice(1), tracks, true), /기록/);
  assert.throws(() => checkDesktop(events, tracks, false), /창 모드/);
  events[2].edge[0] = 32;
  assert.throws(inspect, /여백/);
  events[2].edge[0] = 0;
  for (const update of [{ external: true }, { file: false }, { tracks: ['A'] }, { tracks: ['C', 'A'] }]) {
    assert.throws(() => checkDesktop([...events.slice(0, -1), { ...music, ...update }], tracks, true), /곡 목록/);
  }
});
