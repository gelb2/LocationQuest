// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
import { daeheung, hongdae } from '../../../src/shared/argos-course/order.mjs';
import { say } from '../shared/copy/index.js';
import { isCourse } from './argos-course.js';

export const scanDurationMs = 3000;
const key = 'lq-battle-argos';
export const insidePlace = (place, x, z) => Math.hypot(x - place.at[0], z - place.at[1]) <= place.radiusM;

export function roundLabel(count, returning, completed) {
  if (!returning) return count ? say('{N}회차 진행 중', { N: count + 1 }) : '';
  if (!completed || !count) return say('을지로3가와 홍대입구 스캔 필요');
  return say('{N}회차 클리어 · 을지로3가 복귀 중', { N: count });
}

export function readNavigationProgress(storage, places) {
  const visits = Object.create(null);
  const progress = { count: 0, visits, paid: [] };
  try {
    const saved = JSON.parse(storage?.getItem(key));
    if (Number.isSafeInteger(saved?.count) && saved.count >= 0) progress.count = saved.count;
    // 지우거나 숨긴 코스는 잊는다. 다음 회차는 첫 코스부터 다시 고른다.
    if (isCourse(saved?.lastPlan)) progress.lastPlan = saved.lastPlan;
    for (const id of places.keys()) if (Number.isSafeInteger(saved?.visits?.[id]) && saved.visits[id] > 0) visits[id] = saved.visits[id];
    if (Array.isArray(saved?.paid)) for (const id of saved.paid) if (places.has(id) && !progress.paid.includes(id)) progress.paid.push(id);
  } catch { /* 저장이 막힌 브라우저는 이번 전투에서만 기록한다. */ }
  return progress;
}

export function argosRun(places, storage, send, reset, canFinish) {
  if (reset) try { storage?.removeItem(key); } catch {}
  const progress = readNavigationProgress(storage, new Map(places.map(place => [place.id, place]))), { visits, paid } = progress;
  const states = new Map(places.map(place => [place.id, { inside: false, scanned: false, passed: false, since: Infinity }]));
  // 이번 바퀴에 스캔 값을 받은 장소는 있을 때만 적는다.
  const serialize = () => JSON.stringify({ ...progress, paid: paid.length ? paid : undefined });
  const save = () => {
    if (storage?.mark) storage.mark(key, serialize);
    else try { storage?.setItem(key, serialize()); } catch {}
  };
  const event = (place, phase, reward) => send('place', { id: place.id, tier: place.tier, phase, ...reward && { reward } });
  let water, bridge;
  return {
    progress,
    /** `resortie` 는 결산 판의 재출격이다. 방문은 두고 새 회차를 연다. */
    deploy(fresh, resortie) {
      for (const state of states.values()) { state.inside = state.scanned = state.passed = false; state.since = Infinity; }
      water = bridge = undefined;
      if (fresh) for (const id of Object.keys(visits)) delete visits[id];
      if (fresh || resortie) paid.length = 0;
      // 작전을 확정할 때 방문 전 상태도 남긴다. 작전창만 열어 둔 동안에는 쓰지 않는다.
      save();
    },
    update(x, z, now, goal, reached, stopped, manual, returning) {
      let passed;
      for (const place of places) {
        // 이번 회차에 홍대입구를 마치기 전에는 대흥동에 들어서도 들른 것으로 세지 않는다.
        const state = states.get(place.id), inside = insidePlace(place, x, z) && (place.id !== daeheung || paid.includes(hongdae));
        if (inside !== state.inside) {
          state.inside = inside; state.scanned = state.passed = false; state.since = Infinity;
          event(place, inside ? 'enter' : 'leave');
        }
        if (!inside) continue;
        if (returning && place.final) {
          state.scanned = false; state.since = Infinity;
          continue;
        }
        const pass = manual && !place.final && !(returning && place.id === goal?.id);
        if (pass && !state.passed) {
          state.passed = true;
          (passed ??= []).push(place.id);
        }
        if (state.scanned) continue;
        if (place.tier === 'CORE' && !pass) {
          const atStop = place.id === goal?.id ? reached : !place.final && Math.hypot(x - place.at[0], z - place.at[1]) < 9;
          if (!atStop || !stopped) { state.since = Infinity; continue; }
          state.since = Math.min(state.since, now);
          if (now - state.since < (place.scanDurationMs ?? scanDurationMs)) continue;
        }
        state.scanned = true;
        // 경계를 다시 넘어도 방문과 스캔 값은 한 바퀴에 한 번만 센다.
        const reward = !paid.includes(place.id);
        if (reward) paid.push(place.id);
        // 조기 진입도 정차와 보류 기록을 마쳐야 출발한다. 방문으로는 세지 않는다.
        if ((!place.final || canFinish?.()) && (reward || !visits[place.id])) visits[place.id] = (visits[place.id] ?? 0) + 1;
        save();
        event(place, 'scanned', reward);
      }
      return passed;
    },
    scanned(id) { return states.get(id)?.scanned === true; },
    resume(scanned, goal, returning) {
      for (const place of places) {
        if (!scanned.includes(place.id) || (returning && place.final)) continue;
        const state = states.get(place.id);
        state.inside = state.scanned = true;
        if (!paid.includes(place.id)) paid.push(place.id);
        // 화면과 함께 사라진 도착 로그가 끝나야 다음 경로를 받을 수 있다. 스캔 값은 화면이 닫히기 전에 받았다.
        if (place.id === goal?.id && (returning || place.final)) {
          event(place, 'enter');
          event(place, 'scanned');
        }
      }
    },
    lap(plan, count) {
      progress.count = Math.max(progress.count + 1, count ?? 0);
      progress.lastPlan = plan;
      paid.length = 0;
      save();
      return progress.count;
    },
    water(inRiver, name) {
      if (inRiver && !water) send('water', { kind: 'river' });
      if (name && name !== bridge) send('water', { kind: 'bridge', name });
      water = inRiver; bridge = name;
    },
  };
}

export function routeDeviation(path, cursor, x, z) {
  let nearest = Infinity;
  if (!path?.length) return 0;
  const start = Math.max(0, cursor - 1), end = Math.min(path.length - 1, cursor + 3);
  for (let i = start; i <= end; i++) {
    const [ax, az] = path[i], [bx, bz] = path[Math.min(i + 1, end)];
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    nearest = Math.min(nearest, Math.hypot(x - ax - t * dx, z - az - t * dz));
  }
  return nearest;
}

export function argosLaps(run, final, returnToEuljiro, send, activePlan, canFinish) {
  let confirmed = 0, rebooted = 0, awaitingLog = false;
  return {
    canDepart(stop) {
      if (stop.id !== final.id || !canFinish() || confirmed > rebooted) return true;
      // 마지막 기록은 정차 스캔 뒤에 끝난다. 그사이 직접 몰거나 길을 바꿔도 기록은 한 번만 온다.
      awaitingLog ||= run.scanned(final.id);
      return false;
    },
    arrived(stop) {
      if (stop.id !== final.id) return;
      awaitingLog = false;
      const completed = confirmed > rebooted;
      if (completed) {
        rebooted = run.lap(activePlan(), confirmed);
        send('loop', { count: rebooted });
      }
      return returnToEuljiro(completed);
    },
    reboot(goal, count) {
      if (!awaitingLog && !(goal?.id === final.id && run.scanned(final.id))) return;
      if (Number.isSafeInteger(count) && count > rebooted) confirmed = count;
    },
  };
}

export function argosSelection(preview, names, send, departure = () => undefined) {
  let ticket = 0;
  return (stops, token, failed) => {
    const request = ++ticket;
    if (!stops.length) return;
    const order = stops.slice(), from = departure(order[0]);
    preview(order, async (_, distance) => {
      if (request !== ticket) return;
      if (!Number.isFinite(distance)) { failed?.(); return; }
      const labels = await names(order);
      if (request !== ticket) return;
      const detail = { stops: from ? [from, ...labels] : labels, km: Math.round(distance / 100) / 10 };
      if (token !== undefined) detail.token = token;
      send('route-selected', detail);
    });
  };
}

export function argosDeparture(first, choose, select) {
  let pending, token = 0;
  return {
    get returning() { return Boolean(pending); },
    begin() { select([]); pending = { logged: false, retryAt: 0 }; return [first]; },
    reselect() {
      if (!pending) return;
      select([]);
      pending = { logged: pending.logged, retryAt: 0 };
    },
    cancel() { pending = undefined; select([]); },
    logged() { if (pending) pending.logged = true; },
    printed(number) { if (number !== undefined && pending?.token === number) pending.printed = true; },
    canDepart(stop, now) {
      if (!pending || stop.id !== first.id) return true;
      if (pending.printed) return true;
      if (!pending.logged || pending.plan || now < pending.retryAt) return false;
      const entry = pending;
      entry.plan = choose();
      entry.token = ++token;
      entry.retryAt = now + 3;
      select(entry.plan.stops.slice(1), entry.token, () => { entry.plan = undefined; entry.token = undefined; });
      return false;
    },
    take(stop) {
      if (stop.id !== first.id || !pending?.printed) return;
      const { plan } = pending;
      pending = undefined;
      return plan;
    },
  };
}
