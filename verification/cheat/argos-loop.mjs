// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
import assert from 'node:assert/strict';
import long from '../../game-map/src/battle/argos-long.json' with { type: 'json' };

const origin = 'euljiro_3ga', hongdae = 'hongdae_daeheung', final = 'sillim_dong';
const routes = {
  short: [origin, hongdae, final],
  middle: [origin, 'sinchon_yonsei_univ', hongdae, 'han_river_park', final],
  long,
};
const rate = 32, minutes = { short: 10, middle: 15, long: 30 };

// 32배속에서는 두 번의 폴링 사이에 정차가 끝날 수 있다. 실제 스캔과 경로 출력 순간을 따로 기록한다.
function observe() {
  const trail = window.lapTrail = { events: [], stops: [], frames: 0, longestMs: 0, fault: null };
  const fail = reason => { trail.fault ??= { reason, clock: window.__battle?.field.clock }; };
  addEventListener('webglcontextlost', () => fail('WebGL 연결 끊김'), true);
  addEventListener('error', e => fail(e.message || '스크립트 오류'));
  addEventListener('unhandledrejection', e => fail(String(e.reason).slice(0, 400)));
  addEventListener('lq:argos-place', ({ detail }) => {
    if (detail.phase !== 'scanned') return;
    const { field, view } = window.__battle, nav = field.navigation, goal = nav.stops[0];
    if (goal?.id !== detail.id) return; // 다른 경유지로 가며 우연히 지난 반경은 정류장으로 세지 않는다.
    const { x, z } = view.tank;
    trail.stops.push({ id: detail.id, tier: detail.tier, held: nav.holding, at: field.clock, x, z });
  });
  for (const name of ['reboot', 'loop', 'euljiro-ready', 'route-selected', 'route-printed']) {
    addEventListener('lq:argos-' + name, ({ detail }) => trail.events.push({
      name, at: window.__battle?.field.clock, count: detail?.count, token: detail?.token,
    }));
  }
}

function watchFrames(n) {
  const b = window.__battle, { field } = b, trail = window.lapTrail;
  b.rate = n;
  b.hudRate = n;
  let last = performance.now();
  function check(now) {
    try {
      trail.frames++;
      trail.longestMs = Math.max(trail.longestMs, Math.round(now - last));
      last = now;
      if (window.__battle !== b || !field.ready || !field.navigation.stops.length ||
          !Number.isFinite(b.view.tank.x) || !Number.isFinite(b.view.tank.z)) throw Error('전투 상태·경로 누락');
      if (field.stats.errors.length) throw Error(field.stats.errors[0]);
      if (b.renderer.getContext().isContextLost()) throw Error('WebGL 연결 끊김');
      if (b.rate !== n || b.hudRate !== n) throw Error('주행·기록 배속 변경');
      trail.raf = requestAnimationFrame(check);
    } catch (e) { trail.fault ??= { reason: String(e).slice(0, 400), clock: field.clock }; }
  }
  trail.raf = requestAnimationFrame(check);
}

async function snapshot(page) {
  return page.evaluate(() => {
    const b = window.__battle, f = b.field;
    const story = JSON.parse(localStorage.getItem('lq:argos'));
    const run = JSON.parse(localStorage.getItem('lq-battle-argos'));
    return {
      clock: f.clock, x: b.view.tank.x, z: b.view.tank.z, driven: f.stats.driven,
      plan: b.navigation.activePlan, frame: b.renderer.info.render.frame,
      stops: f.navigation.stops.map(stop => stop.id), scans: story?.scanned, chapters: story?.chapters,
      loops: story?.loops, count: run?.count, visits: run?.visits, early: story?.early,
      round: document.getElementById('battle-round').innerText,
      destination: document.getElementById('battle-destination').innerText,
      trail: window.lapTrail, errors: f.stats.errors.slice(0, 2), lost: b.renderer.getContext().isContextLost(),
    };
  });
}

function live(row) {
  assert.deepEqual(row.errors, []);
  assert.equal(row.lost, false);
  assert.equal(row.trail.fault, null, JSON.stringify(row.trail.fault));
  assert.equal(row.early, false, '선행 스캔 없이 신림동 진입');
}
function arrivals(row, expected) {
  assert.deepEqual(row.trail.stops.map(s => s.id), expected, '정류장 방문 누락 또는 순서 불일치');
  let previous = -1;
  for (const stop of row.trail.stops) {
    assert.ok(stop.at > previous && stop.at <= row.clock && Number.isFinite(stop.x) && Number.isFinite(stop.z),
      stop.id + ' 방문 시각·위치 누락');
    previous = stop.at;
    const core = routes.short.includes(stop.id);
    assert.equal(stop.held, core, stop.id + ' 정차 여부');
    assert.equal(stop.tier, core ? 'CORE' : stop.id === 'han_river_park' ? 'TRANSIT' : 'PASS_THROUGH');
    assert.ok(row.visits[stop.id] > 0 && row.scans.includes(stop.id), stop.id + ' 저장된 방문·스캔 누락');
  }
}
function progressed(a, b) {
  assert.ok(b.frame > a.frame && b.clock > a.clock && b.driven > a.driven && b.trail.frames > a.trail.frames,
    '렌더링·주행·프레임 관측 누락');
}

async function run({ page, start, record, capture }, route) {
  const initial = routes[route], next = route === 'long' ? 'short' : 'long';
  await page.addInitScript(observe);
  await start('/?debug&seed=2');
  await page.waitForFunction(() => performance.getEntriesByName('서울 비행 시작').length);
  await page.locator('[data-entry=battle]').click();
  const plan = page.locator('.argos-operation');
  await plan.locator('[data-plan=' + route + ']').click();
  await plan.locator('[data-go]').click();
  await page.waitForFunction(() => window.__battle?.field.clock > 0, null, { timeout: 75000 });
  const first = await snapshot(page);
  record('첫 출발', first);
  live(first);
  assert.equal(first.plan, route);
  assert.deepEqual(first.stops, initial);
  assert.equal(first.count, 0);
  assert.equal(first.loops, 0);
  assert.deepEqual(first.visits, {});
  assert.deepEqual(first.chapters, [1]);
  assert.deepEqual(first.scans, []);
  let cleared, departed, now;
  const deadline = Date.now() + minutes[route] * 60000;
  try {
    await page.evaluate(watchFrames, rate);
    while (Date.now() < deadline) {
      now = await snapshot(page);
      live(now);
      if (now.loops || now.count) {
        assert.equal(now.loops, 1);
        assert.equal(now.count, 1);
        if (!cleared) {
          cleared = now;
          record('신림동 클리어', now);
          progressed(first, now);
          arrivals(now, initial);
          assert.deepEqual(now.scans.filter(id => initial.includes(id)), initial);
          assert.deepEqual(now.stops, [origin]);
          assert.deepEqual([...now.chapters].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8]);
          assert.match(now.round, /1회차 클리어/);
          assert.doesNotMatch(now.destination, /최종 신림동/);
          await capture('clear');
        } else if (!departed && now.stops[0] && now.stops[0] !== origin) {
          departed = now;
          record('을지로 재출발', now);
          progressed(cleared, now);
          arrivals(now, [...initial, origin]);
          assert.equal(now.visits[origin], 2);
          assert.equal(now.plan, next);
          assert.deepEqual(now.stops, routes[next].slice(1));
          assert.deepEqual([...now.chapters].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
          const { events } = now.trail;
          const tail = events.slice(events.findIndex(e => e.name === 'reboot'));
          assert.deepEqual(tail.map(e => e.name), ['reboot', 'loop', 'euljiro-ready', 'route-selected', 'route-printed']);
          assert.equal(tail[0].count, 1);
          assert.equal(tail[1].count, 1);
          assert.ok(tail[3].token > 0 && tail[3].token === tail[4].token);
          assert.match(now.round, /2회차 진행 중/);
          await capture('return');
        } else if (departed && Math.hypot(now.x - departed.x, now.z - departed.z) >= 300) {
          progressed(departed, now);
          assert.equal(now.plan, next);
          assert.equal(now.stops.at(-1), final);
          await capture('next');
          const last = await snapshot(page);
          live(last);
          progressed(departed, last);
          assert.equal(last.plan, next);
          assert.equal(last.count, 1);
          assert.equal(last.loops, 1);
          assert.equal(last.stops.at(-1), final);
          assert.match(last.round, /2회차 진행 중/);
          assert.deepEqual(last.chapters, departed.chapters);
          assert.ok(Math.hypot(last.x - departed.x, last.z - departed.z) >= 300);
          record('다음 회차 300m 주행', last);
          return;
        }
      }
      await page.waitForTimeout(500);
    }
    assert.fail(minutes[route] + '분 안에 신림동 완료와 을지로 재출발 뒤 300m 주행을 확인하지 못함');
  } catch (e) {
    if (now) record('마지막 관측', now);
    throw e;
  } finally {
    if (!page.isClosed()) await page.evaluate(() => {
      cancelAnimationFrame(window.lapTrail.raf);
      window.__battle.rate = 1;
      window.__battle.hudRate = 1;
    });
  }
}

function scenario(id, route, label) {
  return { id, title: label + ' · 신림동 클리어와 을지로 복귀 뒤 다음 회차 주행',
    conditions: { width: 1190, height: 710, seed: 2, rate, route }, run: ctx => run(ctx, route) };
}
export const loop = scenario('loop', 'short', '짧은 길');
export const extraLoops = [scenario('loop-middle', 'middle', '중간 길'), scenario('loop-long', 'long', '긴 길')];
