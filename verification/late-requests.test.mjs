// 정본: [앱 아이콘](../design/UI-CANON.md#앱-아이콘)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classifyLateRequests, lateRequests } from './late-requests.mjs';

test('브라우저 탭의 아이콘 파일만 따로 적고 다른 이미지와 게임 파일은 실패 목록에 남긴다', () => {
  const stages = [{ name: '투입', at: 10 }], veils = [[0, true], [9, false]];
  const other = ['/apple-touch-icon.png', '/game-map/icon.svg', '/game-map/favicon.ico', '/favicon.ico.webp',
    '/game-map/assets/opening.webp', '/game-map/assets/battle.js', '/game-map/cities/seoul/starts/-1_2-a.bin'];
  const sent = [
    { path: '/icon.svg', at: 14, bytes: 288 },
    { path: '/favicon.ico', at: 15, bytes: 1016 },
    { path: '/icon-192.png', at: 15, bytes: 900 },
    ...other.map((path, i) => ({ path, at: 16 + i, bytes: 120 })),
    { path: '/api/visits', at: 30, bytes: 2 },
    { path: '/game-map/cities/seoul/tiles/-1_2/ground.bin', at: 31, bytes: 200 },
  ];

  const late = other.map(path => ['투입', path, 120]);
  assert.deepEqual(classifyLateRequests(sent, veils, stages), {
    late,
    tabIcons: [
      { stage: '투입', path: '/icon.svg', at: 14, bytes: 288 },
      { stage: '투입', path: '/favicon.ico', at: 15, bytes: 1016 },
      { stage: '투입', path: '/icon-192.png', at: 15, bytes: 900 },
    ],
  });
  assert.deepEqual(lateRequests(sent, veils, stages), late);
});

test('막 뒤에 받아도 되는 길은 막이 걷힌 뒤의 아이콘과 파일을 가른다', () => {
  const stages = [{ name: '동네 단추', at: 10, behind: true }], veils = [[0, true], [20, false]];
  const sent = [
    { path: '/icon.svg', at: 5 },
    { path: '/favicon.ico', at: 19, bytes: 1016 },
    { path: '/game-map/assets/street.webp', at: 19 },
    { path: '/favicon.ico', at: 20 },
    { path: '/game-map/assets/street.webp', at: 20 },
  ];

  assert.deepEqual(classifyLateRequests(sent, veils, stages), {
    late: [['동네 단추', '/game-map/assets/street.webp']],
    tabIcons: [{ stage: '동네 단추', path: '/favicon.ico', at: 20, bytes: null }],
  });
});
