import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('음악 플레이어의 곡은 제목과 유튜브 영상 ID를 갖는다', () => {
  const tracks = JSON.parse(read('../../game-mode/src/ui/music-tracks.json'));
  assert.ok(tracks.length >= 2);
  for (const { title, videoId } of tracks) { assert.ok(title.trim()); assert.match(videoId, /^[\w-]{11}$/); }
  assert.equal(new Set(tracks.map(track => track.videoId)).size, tracks.length);
});

test('유튜브는 액자로만 연다: 지도와 게임 모드의 보안 정책이 스크립트를 열지 않는다', () => {
  const config = read('../../next.config.mjs'), player = read('../../game-mode/src/ui/music-player.js');
  assert.equal(config.match(/musicFrame,/g).length, 2);
  assert.ok(!/script-src[^"]*youtube/.test(config));
  assert.ok(!/createElement\('script'\)/.test(player));
  assert.match(player, /origin !== HOST/);
});
