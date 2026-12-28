// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
import assert from 'node:assert/strict';
import course from '../../src/shared/argos-course/defaults.json' with { type: 'json' };
import { inspectRoad, watchRoad } from './route-memory.mjs';
import { watchLap } from './route-session.mjs';
import { checkLap, pauseAndCheck, readProgress } from './argos-checkpoint.mjs';
import { watchSurface } from './route-surface.mjs';
import { checkPools, watchPools } from './route-pools.mjs';
import { watchWaves } from './route-waves.mjs';

const origin = 'euljiro_3ga', hongdae = 'hongdae_daeheung', final = 'sillim_dong';
const routes = course.plans;
const rate = 32, minutes = { short: 10, middle: 15, long: 30 };
const requiredMs = { [origin]: 4500, [hongdae]: 4200, [final]: 6000 };

export async function waitForFlight(page) {
  try {
    await page.waitForFunction(() => document.querySelector('#boot[data-error]') ||
      performance.getEntriesByName('서울 비행 시작').length, null, { timeout: 120000 });
    const error = page.locator('#boot[data-error]');
    if (await error.count()) throw Error((await error.innerText()).slice(0, 200));
  } catch (cause) {
    throw Error('첫 비행 준비 실패 · 작전 시작 전 · ' + cause.message, { cause });
  }
}

// 32배속에서는 두 번의 폴링 사이에 정차가 끝날 수 있다. 실제 스캔과 경로 출력 순간을 따로 기록한다.
function observe() {
  const trail = window.lapTrail = { events: [], stops: [], replans: [], frames: 0, longestMs: 0, fault: null };
  const fail = reason => { trail.fault ??= { reason, clock: window.__battle?.field.clock }; };
  addEventListener('webglcontextlost', () => fail('WebGL 연결 끊김'), true);
  // 크기 관찰자가 남은 알림을 다음 장에 넘긴다는 브라우저의 알림이다. 그림도 셈도 멈추지 않는다.
  addEventListener('error', e => { if (!/^ResizeObserver loop/.test(e.message)) fail(e.message || '스크립트 오류'); });
  addEventListener('unhandledrejection', e => fail(String(e.reason).slice(0, 400)));
  for (const name of ['reboot', 'loop', 'euljiro-ready', 'route-selected', 'route-printed']) {
    addEventListener('lq:argos-' + name, ({ detail }) => trail.events.push({
      name, at: window.__battle?.field.clock, count: detail?.count, token: detail?.token,
    }));
  }
}

// 첫 출발 전에 연결한다. 한 그림 안의 32걸음도 실제 스캔을 처리하는 시점에 따로 본다.
function watchStops(nextStops) {
  const battle = window.__battle, { field, view, late } = battle, nav = field.navigation, original = nav.onStep;
  const trail = window.lapTrail;
  // 모형을 준비할 때도 step(0)을 부른다. 실제 준비 틱에서 이어지는지 본다.
  if (!Number.isSafeInteger(field.tick) || field.tick < 0 || field.clock !== 0 || typeof original !== 'function')
    throw Error('출발 전 관측 시작 실패');
  const warm = field.tick;
  // 길을 다시 짠 자리. 다리 앞에서 돌아서 먼 다리로 가는 일은 도착만 봐서는 드러나지 않는다.
  const replan = nav.replan;
  nav.replan = (...args) => {
    if (trail.replans.length < 200) trail.replans.push({ clock: +field.clock.toFixed(1), x: Math.round(view.tank.x), z: Math.round(view.tank.z), y: +view.tank.y.toFixed(1),
      stop: nav.stops[0]?.id, remaining: Math.round(nav.remaining), bans: nav.bans.map(ban => ban.map(v => Math.round(v))) });
    return replan(...args);
  };
  let hold, insideStep = false, last = warm, clock = 0, px, pz, restarted = false;
  function point() {
    return { tick: field.tick, clock: field.clock, x: view.tank.x, z: view.tank.z, driven: field.stats.driven,
      frame: battle.renderer.info.render.frame, frames: trail.frames };
  }
  function printed({ detail }) {
    // 첫 그림을 500ms 뒤에 읽으면 이미 출발점을 지났을 수 있다. 경로 출력 완료 때부터 잰다.
    if (!detail?.token || !trail.events.some(e => e.name === 'loop')) return;
    trail.departure = point();
    px = view.tank.x; pz = view.tank.z;
  }
  function measured(goal, reached, stopped, manual) {
    if (field.tick !== last + 1 || !Number.isFinite(field.clock) || field.clock < clock || field.clock - clock > .05 + 1e-9)
      trail.fault ??= { reason: '주행 틱·시각 누락', last, tick: field.tick, previous: clock, clock: field.clock };
    last = field.tick; clock = field.clock;
    const { x, z } = view.tank;
    if (!trail.launch) {
      const operation = battle.records.getItem('lq:argos-operation');
      if (!operation || operation !== localStorage.getItem('lq:argos-operation')) {
        trail.fault ??= { reason: '작전 확정 시 출발점·경로 저장 누락' };
      }
      const saved = JSON.parse(operation);
      trail.launch = { ...point(), warm, origin: saved?.origin, plan: saved?.plan, stops: saved?.stops,
        grid: nav.grid, target: goal?.at, maxFwd: late.steeringPolicy.maxFwd };
    }
    if (manual || field.driveLocked() || field.driven())
      trail.fault ??= { reason: '자동 회차 중 직접 조종·잠금', tick: last, clock, locked: field.driveLocked() };
    if (trail.departure && !trail.at350) {
      const start = trail.departure;
      // tally.watch는 한 걸음에 5m 이상 바뀐 좌표를 주행 거리에 넣지 않는다.
      if (Math.hypot(x - px, z - pz) >= 5)
        trail.fault ??= { reason: '2회차 좌표 건너뜀', tick: last, clock, px, pz, x, z };
      px = x; pz = z;
      if (goal?.id !== trail.launch.origin?.id) restarted = true;
      if (restarted) {
        if (nav.stops.length !== nextStops.length || nextStops.some((id, i) => nav.stops[i].id !== id))
          trail.fault ??= { reason: '2회차 경유지 변경', tick: last, clock, stops: nav.stops.map(p => p.id) };
        const distance = Math.hypot(x - start.x, z - start.z);
        const target = trail.at300 ? 350 : 300;
        if (distance >= target) trail['at' + target] = { ...point(), stops: nav.stops.map(p => p.id) };
      }
    }
    if (goal?.tier === 'CORE' && goal === nav.stops[0] && nav.holding && reached && stopped && !manual && !nav.hasScanned(goal.id)) {
      if (hold?.id !== goal.id) hold = { id: goal.id, rows: [] };
      const { vL, vR } = late.steeringPolicy;
      hold.rows.push([field.tick, field.clock, x, z, Math.max(Math.abs(vL), Math.abs(vR))]);
    } else hold = undefined;
    insideStep = true;
    try { return original.apply(this, arguments); }
    finally { insideStep = false; }
  }
  function scanned({ detail }) {
    if (detail.phase !== 'scanned') return;
    if (nav.stops[0]?.id !== detail.id) {
      if (detail.tier === 'CORE') trail.fault ??= { reason: '경로 밖 필수 스캔', id: detail.id, clock: field.clock };
      return; // 이동 중 다른 통과 지점의 반경에 들어간 경우
    }
    const { x, z } = view.tank;
    const stop = { id: detail.id, tier: detail.tier, held: nav.holding, tick: field.tick, at: field.clock, x, z };
    if (insideStep && hold?.id === detail.id) stop.hold = hold.rows;
    if (!insideStep || (detail.tier === 'CORE' && !stop.hold)) trail.fault ??= { reason: '정차 기록 없는 스캔', ...stop };
    trail.stops.push(stop);
    hold = undefined;
  }
  nav.onStep = measured;
  addEventListener('lq:argos-place', scanned);
  addEventListener('lq:argos-route-printed', printed);
  window.closeLapStops = () => {
    if (nav.onStep === measured) nav.onStep = original;
    nav.replan = replan;
    removeEventListener('lq:argos-place', scanned);
    removeEventListener('lq:argos-route-printed', printed);
  };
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
      window.lapSurface(now);
      trail.raf = requestAnimationFrame(check);
    } catch (e) { trail.fault ??= { reason: String(e).slice(0, 400), clock: field.clock }; }
  }
  trail.raf = requestAnimationFrame(check);
}

async function snapshot(page, recorded) {
  const row = await page.evaluate(seen => {
    const b = window.__battle, f = b.field;
    const story = JSON.parse(b.records.getItem('lq:argos'));
    const run = JSON.parse(b.records.getItem('lq-battle-argos'));
    const side = (...kinds) => ({ spawned: kinds.reduce((a, k) => a + f.stats.spawned[k], 0), kills: kinds.reduce((a, k) => a + f.stats.kills[k], 0) });
    return {
      wave: f.waves.number, ground: side('heavy', 'light'), air: side('air', 'jet'), roadRestarts: f.stats.roadRestarts ?? 0, alive: b.game.enemies.filter(e => e.alive).length,
      clock: f.clock, tick: f.tick, x: b.view.tank.x, z: b.view.tank.z, driven: f.stats.driven,
      plan: b.navigation.activePlan, frame: b.renderer.info.render.frame,
      memory: { ...b.renderer.info.memory, ...window.lapPools(), collection: { ...b.world.collection }, programs: b.renderer.info.programs?.length,
        tiles: f.tiles?.size, built: f.tiles && [...f.tiles.values()].filter(t => t.state === 'built').length },
      stops: f.navigation.stops.map(stop => stop.id), scans: story?.scanned, chapters: story?.chapters,
      loops: story?.loops, count: run?.count, visits: run?.visits, early: story?.early,
      round: document.getElementById('battle-round').innerText,
      destination: document.getElementById('battle-destination').innerText,
      trail: { ...window.lapTrail, stops: window.lapTrail.stops.slice(seen) },
      notes: f.stats.notes.slice(), errors: f.stats.errors.slice(0, 2), lost: b.renderer.getContext().isContextLost(),
    };
  }, recorded.length);
  // 끝난 정차의 틱 목록은 한 번만 전송한다. 이전 표본은 바꾸지 않는다.
  recorded.push(...row.trail.stops);
  row.trail.stops = recorded.slice();
  return row;
}

function live(row) {
  checkPools(row.memory);
  assert.deepEqual(row.errors, []);
  assert.equal(row.lost, false);
  assert.equal(row.trail.fault, null, JSON.stringify(row.trail.fault));
  assert.equal(row.early, false, '선행 스캔 없이 신림동 진입');
}
function stoppedFor(stop, previous, lastTick) {
  const rows = stop.hold, ms = requiredMs[stop.id];
  assert.ok(Array.isArray(rows) && rows.length >= 2, stop.id + ' 정차 기록 없음');
  const [tick, at] = rows[0];
  assert.ok(tick > lastTick && at > previous && at >= 0, stop.id + ' 이전 정차 재사용');
  for (const [i, [n, time, x, z, speed]] of rows.entries()) {
    assert.ok(Number.isSafeInteger(n) && n === tick + i && [time, x, z, speed].every(Number.isFinite) &&
      speed >= 0 && speed < .35, stop.id + ' 정차 틱 누락·이동 ' + n);
    if (!i) continue;
    const [, before, px, pz] = rows[i - 1];
    // 위치는 이번 걸음의 조향 전에 읽는다. 직전 걸음의 속도·시간으로 설명되는 이동만 허용한다.
    const dt = i === 1 ? .05 : before - rows[i - 2][1];
    assert.ok(time > before && time - before <= .05 + 1e-9 && Math.hypot(x - px, z - pz) <= dt * .35 + 1e-9,
      stop.id + ' 정차 중 시각·위치 건너뜀 ' + n);
  }
  assert.deepEqual(rows.at(-1).slice(0, 4), [stop.tick, stop.at, stop.x, stop.z], stop.id + ' 스캔 시점 불일치');
  assert.ok(rows.at(-2)[1] * 1000 - at * 1000 < ms && stop.at * 1000 - at * 1000 >= ms,
    stop.id + ' 정차 ' + ms + 'ms를 채운 첫 틱에서 스캔하지 않음');
}
function arrivals(row, expected, clear) {
  assert.deepEqual(row.trail.stops.map(s => s.id), expected, '정류장 방문 누락 또는 순서 불일치');
  let previous = -1, lastTick = 0;
  for (const [i, stop] of row.trail.stops.entries()) {
    if (clear && i === expected.length - 1) { previous = clear.clock; lastTick = clear.tick; }
    assert.ok(Number.isSafeInteger(stop.tick) && lastTick < stop.tick && stop.tick <= row.tick &&
      stop.at > previous && stop.at <= row.clock && Number.isFinite(stop.x) && Number.isFinite(stop.z),
      stop.id + ' 방문 시각·위치 누락');
    const core = Object.hasOwn(requiredMs, stop.id);
    assert.equal(stop.held, core, stop.id + ' 정차 여부');
    if (core) stoppedFor(stop, previous, lastTick);
    else assert.equal(stop.hold, undefined, stop.id + ' 통과 지점에 정차 기록');
    previous = stop.at; lastTick = stop.tick;
    assert.equal(stop.tier, core ? 'CORE' : stop.id === 'han_river_park' ? 'TRANSIT' : 'PASS_THROUGH');
    assert.ok(row.visits[stop.id] > 0 && row.scans.includes(stop.id), stop.id + ' 저장된 방문·스캔 누락');
  }
}
function progressed(a, b) {
  assert.ok(b.frame > a.frame && b.clock > a.clock && b.tick > a.tick && b.driven > a.driven && b.trail.frames > a.trail.frames,
    '렌더링·주행·프레임 관측 누락');
}

function launched(first, route, initial) {
  const p = first.trail.launch;
  assert.equal(p.origin.id, origin);
  assert.equal(p.plan, route);
  assert.deepEqual(p.stops, initial.slice(1));
  assert.equal(p.tick, p.warm + 1);
  assert.ok(p.tick <= first.tick && p.clock <= first.clock && p.maxFwd === 8.4);
  assert.deepEqual(p.target, p.origin.at.map((v, i) => v + p.grid[i]), '지정한 출발점과 경로 시작 불일치');
  assert.deepEqual([p.x, p.z], p.target, '지정한 도로점과 첫 위치 불일치');
  assert.ok(Math.hypot(first.x - p.x, first.z - p.z) < 9, '첫 출발에서 을지로 종점 이탈');
}
function nextDrive(last, expected, departed) {
  const { launch, departure, at300, at350, stops } = last.trail;
  const scan = stops.at(-1);
  assert.deepEqual(departed.trail.departure, departure, '2회차 출발점 변경');
  assert.equal(departure.clock, departed.trail.events.at(-1).at, '경로 출력 시점 불일치');
  assert.ok(scan.id === origin && scan.tick <= departure.tick && departure.tick <= departed.tick &&
    Math.hypot(departure.x - scan.x, departure.z - scan.z) < 9, '을지로 정차 완료 전에 재출발');
  const trail = [departure, at300, at350, last.afterCapture, last];
  for (const [i, b] of trail.entries()) {
    assert.ok([b.tick, b.frame, b.frames].every(v => Number.isSafeInteger(v) && v >= 0) &&
      [b.clock, b.x, b.z, b.driven].every(Number.isFinite), '2회차 주행값 누락');
    if (!i) continue;
    const a = trail[i - 1], elapsed = b.clock - a.clock;
    const moved = Math.hypot(b.x - a.x, b.z - a.z);
    assert.deepEqual(b.stops, expected, '2회차 경유지 누락');
    // 350m를 처음 넘긴 그림이 곧 촬영한 그림이어도 된다. 촬영 후에는 반드시 더 진행해야 한다.
    assert.ok(elapsed >= 0 && elapsed <= (b.tick - a.tick) * .05 + 1e-8 &&
      moved <= b.driven - a.driven + 1e-7, '2회차 틱·이동 거리 불일치');
    if (i !== 3) assert.ok(b.tick > a.tick && elapsed > 0 && b.frame > a.frame && b.frames > a.frames &&
      moved > 0, '2회차 그림·위치 정지');
    const away = Math.hypot(b.x - departure.x, b.z - departure.z);
    assert.ok(away >= (i === 1 ? 300 : 350) && away <= launch.maxFwd * (b.clock - departure.clock) + 1e-7,
      '2회차 이동 시간·거리 불일치: ' + JSON.stringify({ i, away, ...Object.fromEntries(trail.map((p, k) => [k, [p.x, p.z, p.clock, p.driven].map(v => +v.toFixed(1))])) }));
  }
}

async function run({ page, start, record, capture, position }, route) {
  const initial = routes[route], next = route === 'long' ? 'short' : 'long';
  await page.addInitScript(observe);
  await start('/?debug&seed=2');
  await waitForFlight(page);
  await page.evaluate(watchPools);
  await page.evaluate(watchStops, routes[next].slice(1));
  await page.locator('[data-entry=battle]').click();
  const plan = page.locator('.argos-operation');
  const choice = plan.locator('[data-plan=' + route + ']');
  await choice.click();
  assert.equal(await choice.getAttribute('aria-pressed'), 'true', route + ' 첫 클릭으로 경로 선택 실패');
  await plan.locator('[data-go]').click();
  await page.waitForFunction(() => window.__battle?.field.clock > 0, null, { timeout: 75000 });
  const recorded = [], first = await snapshot(page, recorded);
  const waves = watchWaves(), road = watchRoad(), inspect = () => page.evaluate(inspectRoad);
  await road(first, inspect);
  position?.(first);
  record('첫 출발', first);
  live(first);
  launched(first, route, initial);
  assert.equal(first.plan, route);
  assert.deepEqual(first.stops, initial);
  assert.equal(first.count, 0);
  assert.equal(first.loops, 0);
  assert.deepEqual(first.visits, {});
  assert.deepEqual(first.chapters, [1]);
  assert.deepEqual(first.scans, []);
  assert.deepEqual(first.trail.stops, []);
  let cleared, departed, afterCapture, now;
  const deadline = Date.now() + minutes[route] * 60000;
  try {
    await page.evaluate(watchSurface);
    await page.evaluate(watchFrames, rate);
    while (Date.now() < deadline) {
      now = await snapshot(page, recorded);
      await road(now, inspect);
      position?.(now);
      live(now);
      waves(now);
      if (now.loops || now.count) {
        assert.equal(now.loops, 1);
        assert.equal(now.count, 1);
        if (!cleared) {
          cleared = now;
          now.saved = await page.evaluate(readProgress, true);
          checkLap(now, now.saved);
          record('신림동 클리어', now);
          progressed(first, now);
          arrivals(now, initial);
          const scan = now.trail.stops[0], { launch } = first.trail;
          assert.ok(scan.hold[0][0] >= launch.tick && scan.at > first.clock &&
            Math.hypot(scan.x - launch.x, scan.z - launch.z) < 9, '지정한 출발점과 을지로 첫 스캔 불일치');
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
          arrivals(now, [...initial, origin], cleared);
          assert.equal(now.visits[origin], 2);
          assert.equal(now.plan, next);
          assert.deepEqual(now.stops, routes[next].slice(1));
          assert.deepEqual([...now.chapters].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
          const { events } = now.trail;
          const tail = events.slice(events.findIndex(e => e.name === 'reboot'));
          assert.deepEqual(tail.map(e => e.name), ['reboot', 'loop', 'euljiro-ready', 'route-selected', 'route-printed']);
          assert.equal(tail[0].count, 1);
          assert.equal(tail[1].count, 1);
          assert.deepEqual(cleared.trail.events.slice(-2), tail.slice(0, 2), '클리어 당시 재기동·회차 기록 누락');
          assert.ok(cleared.trail.stops.at(-1).at <= tail[0].at && tail[0].at <= tail[1].at &&
            tail[1].at <= cleared.clock && cleared.clock < tail[2].at && tail[2].at <= tail[3].at &&
            now.trail.stops.at(-1).at <= tail[3].at && tail[3].at <= tail[4].at && tail[4].at <= now.clock,
            '스캔·엔딩·재출발 시각 불일치');
          assert.ok(tail[3].token > 0 && tail[3].token === tail[4].token);
          assert.match(now.round, /2회차 진행 중/);
          await capture('return');
        } else if (departed && now.trail.at350 && !afterCapture) {
          progressed(departed, now);
          assert.equal(now.plan, next);
          assert.equal(now.stops.at(-1), final);
          await capture('next');
          const shot = await snapshot(page, recorded);
          live(shot);
          afterCapture = { tick: shot.tick, clock: shot.clock, x: shot.x, z: shot.z, driven: shot.driven,
            frame: shot.frame, frames: shot.trail.frames, stops: shot.stops };
        } else if (afterCapture && now.driven > afterCapture.driven) {
          const last = { ...now, afterCapture, frames: now.trail.frames };
          progressed(departed, last);
          assert.equal(last.plan, next);
          assert.equal(last.count, 1);
          assert.equal(last.loops, 1);
          assert.equal(last.stops.at(-1), final);
          assert.match(last.round, /2회차 진행 중/);
          assert.deepEqual(last.chapters, departed.chapters);
          assert.deepEqual(last.trail.events.slice(0, departed.trail.events.length), departed.trail.events, '이전 회차 기록 변경');
          nextDrive(last, routes[next].slice(1), departed);
          checkPools(last.memory, true);
          last.saved = await pauseAndCheck(page);
          checkLap(last, last.saved);
          assert.equal(last.saved.operation.plan, next);
          assert.deepEqual(last.saved.operation.stops, routes[next].slice(1));
          record('다음 회차 300m 주행', last);
          return;
        }
      }
      await page.waitForTimeout(500);
    }
    assert.fail(minutes[route] + '분 안에 신림동 완료와 을지로 재출발 뒤 300·350m 통과 및 촬영 후 주행을 확인하지 못함');
  } catch (e) {
    if (now) record('마지막 관측', afterCapture ? { ...now, afterCapture } : now);
    throw e;
  } finally {
    if (!page.isClosed()) await page.evaluate(() => {
      cancelAnimationFrame(window.lapTrail.raf);
      window.closeLapStops();
      window.__battle.rate = 1;
      window.__battle.hudRate = 1;
    });
  }
}

function scenario(id, route, label) {
  return { id, title: label + ' · 신림동 클리어와 을지로 복귀 뒤 다음 회차 주행',
    conditions: { width: 1190, height: 710, seed: 2, rate, route }, run: ctx => watchLap(ctx, session => run(session, route)) };
}
export const loop = scenario('loop', 'short', '짧은 길');
export const extraLoops = [scenario('loop-middle', 'middle', '중간 길'), scenario('loop-long', 'long', '긴 길')];
