import assert from 'node:assert/strict';
import test from 'node:test';
import { watchRelease } from './mapped/new-release.js';

function setup(statuses) {
  const heard = [], asked = [], page = { hidden: false, querySelector: () => ({ getAttribute: () => '/index-1.js' }), addEventListener: (_, f) => heard.push(f) };
  let time = 0, told = 0;
  watchRelease(() => told++, { page, now: () => time, ask: async (url, options) => { asked.push([url, options.method]); const status = statuses.shift(); if (!status) throw new TypeError('끊김'); return { status }; } });
  return { asked, told: () => told, async leave(ms) { page.hidden = true; await heard[0](); time += ms; page.hidden = false; await heard[0](); } };
}

test('오래 떠나 있다 돌아왔을 때만 묻고, 앞 판의 파일이 없으면 한 번 알린다', async () => {
  const page = setup([200, 0, 404]);
  await page.leave(5000);
  assert.deepEqual(page.asked, []);
  await page.leave(40000);
  await page.leave(40000);
  assert.equal(page.told(), 0, '파일이 남아 있거나 통신이 끊긴 때는 새 판이 아니다');
  await page.leave(40000);
  await page.leave(40000);
  assert.equal(page.told(), 1);
  assert.deepEqual(page.asked, Array(3).fill(['/index-1.js', 'HEAD']));
});
