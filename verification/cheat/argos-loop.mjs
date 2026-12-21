// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
import assert from 'node:assert/strict';

const initial = ['euljiro_3ga', 'hongdae_daeheung', 'sillim_dong'];
const rate = 32;

async function snapshot(page) {
  return page.evaluate(() => {
    const b = window.__battle, f = b.field;
    const story = JSON.parse(localStorage.getItem('lq:argos'));
    const run = JSON.parse(localStorage.getItem('lq-battle-argos'));
    return {
      clock: f.clock, x: b.view.tank.x, z: b.view.tank.z, driven: f.stats.driven,
      stops: f.navigation.stops.map(stop => stop.id), scans: story?.scanned, chapters: story?.chapters,
      loops: story?.loops, count: run?.count, visits: run?.visits,
      round: document.getElementById('battle-round').innerText,
      destination: document.getElementById('battle-destination').innerText,
      events: window.lapEvents, errors: f.stats.errors.slice(0, 2), lost: b.renderer.getContext().isContextLost(),
    };
  });
}

async function run({ page, start, record, capture }) {
  await page.addInitScript(() => {
    window.lapEvents = [];
    for (const name of ['reboot', 'loop', 'euljiro-ready', 'route-printed']) {
      addEventListener('lq:argos-' + name, e => window.lapEvents.push({
        name, at: window.__battle?.field.clock, count: e.detail?.count, token: e.detail?.token,
      }));
    }
  });
  await start('/?debug&seed=2');
  await page.waitForFunction(() => performance.getEntriesByName('서울 비행 시작').length);
  await page.locator('[data-entry=battle]').click();
  const plan = page.locator('.argos-operation');
  await plan.locator('[data-plan=short]').click();
  await plan.locator('[data-go]').click();
  await page.waitForFunction(() => window.__battle?.field.clock > 0, null, { timeout: 75000 });
  const first = await snapshot(page);
  record('첫 출발', first);
  assert.deepEqual(first.stops, initial);
  assert.equal(first.count ?? 0, 0);
  assert.equal(first.loops ?? 0, 0);
  await page.evaluate(n => { window.__battle.rate = n; window.__battle.hudRate = n; }, rate);
  let cleared, departed;
  const deadline = Date.now() + 600000;
  try {
    while (Date.now() < deadline) {
      const now = await snapshot(page);
      assert.deepEqual(now.errors, []);
      assert.equal(now.lost, false);
      if (now.loops || now.count) {
        assert.equal(now.loops, 1);
        assert.equal(now.count, 1);
        if (!cleared) {
          cleared = now;
          record('신림동 클리어', now);
          assert.deepEqual(now.scans.filter(id => initial.includes(id)), initial);
          assert.deepEqual(now.stops, [initial[0]]);
          assert.match(now.round, /1회차 클리어/);
          assert.doesNotMatch(now.destination, /최종 신림동/);
          await capture('clear');
        } else if (!departed && now.stops[0] && now.stops[0] !== initial[0]) {
          departed = now;
          record('을지로 재출발', now);
          assert.equal(now.visits.euljiro_3ga, 2);
          assert.equal(now.stops.at(-1), initial.at(-1));
          assert.equal(new Set(now.stops).size, 11);
          assert.ok(Array.from({ length: 11 }, (_, i) => i + 1).every(id => now.chapters.includes(id)));
          const confirmed = now.events.findIndex(e => e.name === 'reboot' && e.count === 1);
          const events = now.events.slice(confirmed);
          assert.deepEqual(events.map(e => e.name), ['reboot', 'loop', 'euljiro-ready', 'route-printed']);
          assert.equal(events[1].count, 1);
          assert.ok(events[3].token > 0);
          assert.match(now.round, /2회차 진행 중/);
          await capture('return');
        } else if (departed && Math.hypot(now.x - departed.x, now.z - departed.z) >= 300) {
          assert.ok(now.driven > departed.driven && departed.driven > cleared.driven);
          record('다음 회차 300m 주행', now);
          await capture('next');
          return;
        }
      }
      await page.waitForTimeout(500);
    }
    record('시간 초과', await snapshot(page));
    assert.fail('10분 안에 신림동 완료와 을지로 재출발 뒤 300m 주행을 확인하지 못함');
  } finally {
    if (!page.isClosed()) await page.evaluate(() => { window.__battle.rate = 1; window.__battle.hudRate = 1; });
  }
}

export const loop = { id: 'loop', title: '신림동 클리어와 을지로 복귀 뒤 다음 회차 주행',
  conditions: { width: 1190, height: 710, seed: 2, rate }, run };
