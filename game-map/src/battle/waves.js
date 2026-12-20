// 정본: [웨이브](../../../game-mode/README.md#웨이브)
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

export function waveQueue(plan = number => waveLevel(number).groups) {
  let number = 0, group = 0, next = 0, groups, firstAt, secondAt, finishedAt = -Infinity;
  return {
    get number() { return number; },
    get level() { return waveLevel(number || 1); },
    get group() { return group; },
    step(now, alive, spawn) {
      if (!groups) {
        if (alive > 3 || now < finishedAt + 4) return false;
        groups = plan(number + 1);
        group = next = 0;
        firstAt = secondAt = undefined;
      }
      const units = groups[group];
      if (group === 1 && secondAt === undefined) {
        if (alive >= groups[0].length / 2 && now < firstAt + 20) return false;
        secondAt = now;
      }
      if (alive + units.length - next > liveLimit) return false;
      while (next < units.length) {
        if (!spawn(units[next], waveLevel(group === 0 && next === 0 ? number + 1 : number), next, units.length)) return true;
        if (group === 0 && next === 0) number++;
        next++;
      }
      if (group === 0) { group = 1; next = 0; firstAt = now; }
      else { groups = undefined; finishedAt = now; }
      return true;
    },
  };
}
