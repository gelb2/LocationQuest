// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
// 작전 길 네 갈래와 목적지 이동 182쌍을 자동 주행으로 달려, 5초 동안 3m 를 줄이지 못한 자리와 곧은 거리의 두 배 넘게 도는 자리를 표로 낸다.
// 길 142개, 1,577km를 달린다. 표는 끝에 한 번 나오고, 그 전에는 길 스무 개마다 몇 번째인지 낸다.
//   node verification/drive/run.mjs [결과.json]
import { writeFileSync } from 'node:fs';
import { places, plans, routes, follow, field, navigation, roadGrid } from './world.mjs';

const still = 5, gain = 3, apart = 60, detourExtra = 200;
export const length = points => points.reduce((sum, p, i) => i ? sum + Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) : 0, 0);

export function legs() {
  const made = [];
  for (const [name, order] of Object.entries(plans())) for (const leg of routes(order)) made.push({ name, ...leg });
  for (const a of places) for (const b of places) if (a !== b) for (const leg of routes([a.id, b.id])) made.push({ name: '목적지 이동', ...leg });
  return made;
}

/** 길 위의 두 점 사이가 곧은 거리의 두 배를 넘고 200m 넘게 더 가는 구간. 겹치면 가장 많이 도는 것을 남긴다. */
export function detours(points) {
  const run = [0];
  for (let i = 1; i < points.length; i++) run.push(run[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const found = [];
  for (let i = 0; i < points.length; i++) {
    let best;
    for (let j = i + 2; j < points.length && run[j] - run[i] < 6000; j++) {
      const along = run[j] - run[i], straight = Math.hypot(points[j][0] - points[i][0], points[j][1] - points[i][1]);
      if (along > 2 * straight && along - straight > detourExtra && (!best || along - straight > best.extra)) best = { i, j, along, straight, extra: along - straight };
    }
    if (best) found.push(best);
  }
  found.sort((a, b) => b.extra - a.extra);
  const kept = [];
  for (const one of found) if (!kept.some(other => one.i < other.j && one.j > other.i)) kept.push(one);
  return kept.map(({ i, j, along, straight }) => ({ from: points[i].map(Math.round), to: points[j].map(Math.round), along: Math.round(along), straight: Math.round(straight) }));
}

async function main() {
  const all = legs(), stalls = [], rounds = [], lost = [], replans = [];
  let done = 0, seconds = 0, driven = 0;
  const near = (list, at) => list.find(one => Math.hypot(one.at[0] - at[0], one.at[1] - at[1]) < apart);
  const seen = new Set();
  for (const leg of all) {
    const id = leg.from + '>' + leg.to + '>' + leg.points.length;
    if (seen.has(id)) continue;
    seen.add(id);
    driven++;
    if (driven % 20 === 0) console.error(`길 ${driven}개째, ${Math.round(performance.now() / 1000)}초`);
    for (const one of detours(leg.points)) { const known = near(rounds, one.from); if (known) known.uses.push(leg.name + ' ' + leg.from + '→' + leg.to); else rounds.push({ at: one.from, ...one, uses: [leg.name + ' ' + leg.from + '→' + leg.to] }); }
    let least = Infinity, mark = field.clock, stall, touched = new Set(), route = navigation.paths[0];
    const started = field.clock;
    const arrived = await follow(leg.points, p => {
      for (const b of field.near(p.x, p.z, 8)) if (!b.isDeck && b.pushed && b.state === 'intact') touched.add(b);
      // 길을 다시 찾으면 남은 거리를 새 길에서 잰다. 막혀서 다시 찾은 자리는 따로 센다.
      if (navigation.paths[0] !== route) {
        if (route && navigation.paths[0]) { const at = [Math.round(p.x), Math.round(p.z)], known = near(replans, at); if (known) known.uses++; else replans.push({ at, uses: 1, extra: Math.round(navigation.remaining - least), leg: leg.name + ' ' + leg.from + '→' + leg.to }); }
        route = navigation.paths[0]; least = Infinity;
        return; // 새 길의 남은 거리는 다음 걸음에서 셈한다.
      }
      if (navigation.remaining < least - gain) { least = navigation.remaining; mark = field.clock; if (stall) { stall.seconds = Math.round((field.clock - stall.since) * 10) / 10; stall = undefined; touched = new Set(); } return; }
      if (!stall && field.clock - mark > still) {
        const at = [Math.round(p.x), Math.round(p.z)];
        stall = near(stalls, at);
        if (!stall) stalls.push(stall = { at, uses: [], since: mark, seconds: 0, houses: [], water: 0 });
        else stall.since = mark;
        stall.uses.push(leg.name + ' ' + leg.from + '→' + leg.to);
        for (const b of touched) if (!stall.houses.some(h => h.key === b.key)) stall.houses.push({ key: b.key, name: b.name, hold: Math.round(b.hold * 10) / 10, high: b.h });
        stall.water ||= field.clock - field.shore < 1 ? 1 : 0;
      }
      // 60초를 못 벗어나면 그 길은 거기서 끝낸다.
      if (stall && field.clock - stall.since > 60) { stall.seconds = 60; lost.push({ at: stall.at, leg: leg.name + ' ' + leg.from + '→' + leg.to }); return false; }
    }, length(leg.points) / 8.4 * 3 + 120);
    seconds += field.clock - started;
    if (arrived) done++; else if (!lost.some(one => one.leg === leg.name + ' ' + leg.from + '→' + leg.to)) lost.push({ at: null, leg: leg.name + ' ' + leg.from + '→' + leg.to });
  }
  for (const stall of stalls) delete stall.since;
  const result = { legs: driven, arrived: done, seconds: Math.round(seconds), stalls, rounds, lost, replans, grid: roadGrid };
  if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(result, null, 1));
  console.log(`길 ${driven} · 도착 ${done} · 주행 ${Math.round(seconds)}초 · 5초 넘게 못 나아간 자리 ${stalls.length} · 두 배 넘게 도는 자리 ${rounds.length}`);
  console.log('길을 다시 찾은 자리', replans.length, JSON.stringify(replans.map(r => [r.at, r.uses, r.extra])));
  console.log('| 자리(x, z) | 초 | 지나는 길 수 | 물 | 건물(버티는 시간) |\n| --- | --- | --- | --- | --- |');
  for (const s of stalls.sort((a, b) => b.seconds - a.seconds)) console.log(`| ${s.at} | ${s.seconds} | ${s.uses.length} | ${s.water ? '예' : ''} | ${s.houses.map(h => `${h.name}(${h.hold})`).join(', ').slice(0, 160)} |`);
}
if (process.argv[1] === new URL(import.meta.url).pathname) await main();
