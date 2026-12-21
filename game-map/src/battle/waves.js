// 정본: [웨이브](../../../design/BATTLE-CANON.md#웨이브)
export const liveLimit = 24;
export const kinds = ['heavy', 'light', 'air', 'jet'];
const counts = [[3, 4, 2, 1], [4, 5, 3, 2], [5, 6, 3, 2], [6, 7, 4, 3], [7, 7, 5, 3], [8, 7, 5, 4]];
const first = [[3, 1, 1, 0], [2, 2, 2, 1], [3, 2, 2, 1], [3, 4, 2, 1], [4, 3, 2, 2], [4, 4, 2, 2]];
const slots = [1, 1, 2, 2, 2, 3];
const interval = [[1, 1], [1, 1], [2.4 / 2.6, 3.4 / 3.6], [2.4 / 2.6, 3.4 / 3.6], [2 / 2.6, 3 / 3.6], [2 / 2.6, 3 / 3.6]];
const spread = [1, 1, .08 / .09, .08 / .09, .06 / .09, .06 / .09];
const expand = row => kinds.flatMap((kind, i) => Array(row[i]).fill(kind));
const levels = counts.map((row, i) => ({
  difficulty: i + 1,
  groups: [expand(first[i]), expand(row.map((n, k) => n - first[i][k]))],
  health: 1 + i / 12,
  slots: slots[i],
  interval: interval[i],
  spread: spread[i],
}));
export const waveLevel = number => levels[Math.min(number, levels.length) - 1];

export function attackDelay(low, high, level, roll) {
  const [a, b] = level?.interval ?? interval[0];
  return low * a * (1 - roll) + high * b * roll;
}

export function waveQueue(plan = number => waveLevel(number).groups, resume = 1) {
  let number = Math.max(0, resume - 1), group = 0, groups, upcoming, pending, began, firstAt, started, attempted, finishedAt = -Infinity;
  let upcomingNumber;
  function next(wanted = number + 1) {
    if (wanted !== upcomingNumber || !upcoming) { upcomingNumber = wanted; upcoming = plan(wanted); }
    return upcoming;
  }
  return {
    get number() { return number; },
    get level() { return waveLevel(number || 1); },
    get group() { return group; },
    upcoming: () => groups ? groups[group] : next()[0],
    later: () => groups && group === 1 ? next(number + (started ? 1 : 2))[0] : (groups ?? next())[1],
    step(now, alive, spawn, prepared = true) {
      if (!groups) {
        if (alive > 3 || now < finishedAt + 4) return false;
        groups = next(); upcoming = undefined;
        group = 0; pending = undefined; started = false;
      }
      const units = groups[group];
      if (!pending) {
        if (group === 1 && alive >= groups[0].length / 2 && now < firstAt + 20) return false;
        if (alive + units.length > liveLimit) return false;
        pending = units.map((_, i) => i);
        began = now; attempted = false;
      }
      if (alive + pending.length > liveLimit || !attempted && !prepared && now < began + 6) return false;
      attempted = true;
      const level = waveLevel(started ? number : number + 1);
      let waiting = 0;
      for (const i of pending) {
        if (spawn(units[i], level, i, units.length, started ? number : number + 1, group + 1)) {
          if (!started) { number++; started = true; }
        } else pending[waiting++] = i;
      }
      pending.length = waiting;
      if (waiting && now < began + 6) return true;
      if (group === 0) { group = 1; pending = undefined; firstAt = now; }
      else { groups = undefined; finishedAt = now; }
      return true;
    },
  };
}

/** 단일 후보의 나라를 먼저 세고, 각 자리에 지금까지 가장 적게 나온 나라를 고른다. */
export function waveRoster(fleet, seed, number) {
  let state = (seed ^ Math.imul(number, 0x9e3779b9)) >>> 0;
  const pick = n => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return Math.floor(state / 4294967296 * n); };
  return waveLevel(number).groups.map(group => {
    const used = new Map();
    const count = country => used.get(country) ?? 0;
    const add = country => used.set(country, count(country) + 1);
    for (const kind of group) if (fleet[kind].length === 1) add(fleet[kind][0].country);
    return group.map(kind => {
      const models = fleet[kind];
      if (models.length === 1) return { kind, spec: models[0] };
      const least = Math.min(...models.map(spec => count(spec.country)));
      const candidates = models.filter(spec => count(spec.country) === least);
      const spec = candidates[pick(candidates.length)];
      add(spec.country);
      return { kind, spec };
    });
  });
}
