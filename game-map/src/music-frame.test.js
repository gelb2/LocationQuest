// 정본: [음악 플레이어](../../design/BATTLE-CANON.md#음악-플레이어)
// 기본 목록에 유튜브 곡을 둘 때의 재생(music-player/frame.js). 지금 목록에는 없어 시험 곡을 더해 본다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { click, give, player, settle, withFrames } from '../../verification/music-player/page.mjs';

const songs = JSON.parse(readFileSync(new URL('../../game-mode/src/ui/music-tracks.json', import.meta.url), 'utf8')), tracks = withFrames(songs);

test('기본 곡을 밖에서 멈추면 단추도 멈춤이 되고 한 번 눌러 다시 튼다', async t => {
  const { key, dock, press, tell, sent } = await player(t);
  click(key);
  press('play');
  tell('onReady');
  tell('onStateChange', 1);
  tell('onStateChange', 2);
  assert.equal(dock.dataset.playing, 'false');
  assert.equal(dock.querySelector('[data-do=play]')['aria-label'], '재생');
  // 밖에서 다시 틀면 멈추지 않고 재생 중으로 돌아온다.
  tell('onStateChange', 1);
  assert.equal(dock.dataset.playing, 'true');
  assert.equal(sent('pauseVideo').length, 0);
  tell('onStateChange', 2);
  const played = sent('playVideo').length;
  press('play');
  assert.equal(sent('playVideo').length, played + 1);
  assert.equal(sent('pauseVideo').length, 0);
});

test('위치를 옮길 때와 멈췄다 바로 틀 때 온 멈춤 알림은 재생을 끊지 않고, 곡 끝의 멈춤 뒤에도 다음 곡으로 잇는다', async t => {
  const { key, dock, press, tell, title } = await player(t);
  click(key);
  press('play');
  tell('onReady');
  tell('infoDelivery', { playerState: 1, duration: 100, currentTime: 5 });
  press('play'); press('play'); // 멈춤, 재생. 멈춤 알림이 늦게 온다.
  tell('onStateChange', 2);
  assert.equal(dock.querySelector('[data-do=play]')['aria-label'], '일시정지');
  tell('onStateChange', 1);
  const range = dock.querySelector('.music-timeline input');
  range.value = 50;
  range.dispatchEvent(new Event('input'));
  tell('onStateChange', 2);
  assert.equal(dock.querySelector('[data-do=play]')['aria-label'], '일시정지');
  tell('infoDelivery', { currentTime: 50 });
  tell('onStateChange', 1);
  tell('onStateChange', 2);
  tell('onStateChange', 0);
  assert.equal(title.textContent, tracks[0].title);
  assert.equal(dock.querySelector('[data-do=play]')['aria-label'], '일시정지');
});

test('마지막 곡 다음에는 끝이 없는 방송을 건너뛴다', async t => {
  give(t, { fetch: async url => new Response(url) });
  const { key, audios, title, rows, press, tell } = await player(t);
  assert.equal(title.textContent, '시험 방송');
  click(key);
  click(rows()[songs.length - 1].children[0]);
  for (let i = 0; i < 6; i++) await settle();
  audios[0].dispatchEvent(new Event('ended'));
  assert.equal(title.textContent, '시험 영상 곡');
  tell('onReady'); tell('onStateChange', 1); tell('onStateChange', 0);
  assert.equal(title.textContent, tracks[0].title);
  press('play');
});
