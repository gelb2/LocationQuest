import assert from 'node:assert/strict';
import test from 'node:test';
import { addSpots, nextStep } from './mapped/next-step.js';

test('the map links to the next mission on a line of its own and keeps its link without the game server', async () => {
  const link = { href: '/', textContent: '코스 고르기', dataset: {} }, course = { textContent: '', hidden: true };
  assert.deepEqual(await nextStep(link, course, async () => { throw new TypeError('offline'); }), {});
  assert.deepEqual(await nextStep(link, course, async () => new Response('', { status: 503 })), {});
  assert.deepEqual([link.href, link.textContent, course.textContent, course.hidden], ['/', '코스 고르기', '', true]);
  await nextStep(link, course, async () => Response.json({ href: '/runs/1', label: '다음 미션 받기', title: '경안천 한 바퀴', spots: [] }));
  assert.deepEqual([link.href, link.textContent, course.textContent, course.hidden], ['/runs/1', '다음 미션 받기', '경안천 한 바퀴', false]);
});

test('photo points outside the map are left out', () => {
  const data = { manifest: { originWgs84: [127.2604, 37.4116], bounds: [-400, -400, 400, 400] }, places: { landmarks: [] },
    elevation: { origin: [-400, -400], pitch: 800, cols: 2, rows: 2, heights: [5, 5, 5, 5] } };
  addSpots(data, { spots: [{ latitude: 37.4106, longitude: 127.26 }, { latitude: 37.5, longitude: 127.26 }] });
  assert.deepEqual(data.places.landmarks.map(place => [place.title, place.unnamed, place.baseY]), [['찾을 장소', true, 5]]);
});
