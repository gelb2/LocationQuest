// 정본: [웨이브](../../../design/BATTLE-CANON.md#웨이브)

export const liveLimit = 24;
export const kinds = ['heavy', 'light', 'air', 'jet'];
const interval = [[1, 1], [1, 1], [2.4 / 2.6, 3.4 / 3.6], [2.4 / 2.6, 3.4 / 3.6], [2 / 2.6, 3 / 3.6], [2 / 2.6, 3 / 3.6]];
const spread = [1, 1, .08 / .09, .08 / .09, .06 / .09, .06 / .09];
const expand = row => kinds.flatMap((kind, i) => Array(row[i]).fill(kind));
const build = rows => rows.map(({ first, second, slots, health }, i) => ({
  difficulty: i + 1, groups: [expand(first), expand(second)], health, slots, interval: interval[i], spread: spread[i],
}));
export function attackDelay(low, high, level, roll) {
  const [a, b] = level?.interval ?? interval[0];
  return low * a * (1 - roll) + high * b * roll;
}

// 자리가 자주 무효화돼도 매번 첫 기종만 확인하지 않는다. 실제 편성 순서는 바꾸지 않는다.
export function nextSpawnSlot(pack, availability) {
  const { slots } = pack;
  for (let n = 0; n < slots.length; n++) {
    const slot = slots[pack.cursor];
    pack.cursor = (pack.cursor + 1) % slots.length;
    if (slot.done) continue;
    if (!slot.checked || slot.reason === 'pool' && !availability?.(slot.spec)) return slot;
  }
}

/** 적어 둔 진행(`checkpoint`). 덜 적혔거나 옛 저장이면 비어 있다. */
const readLeft = left => left && Number.isSafeInteger(left.number) && left.number >= 0 && (left.group === undefined || [0, 1].includes(left.group)) && (left.waiting === undefined || Array.isArray(left.waiting)) ? left : undefined;

/** 편성표가 바뀌면 캐시를 다시 만든다. */
export function createWaveRules(readRows) {
  let levels, from;
  function waveLevel(number) {
    const rows = readRows();
    if (from !== rows) levels = build(from = rows);
    return levels[Math.min(number, levels.length) - 1];
  }

  /** `resume` 웨이브의 첫 무리부터 연다. `left` 가 있으면 보내다 만 무리에서 잇는다. */
  function waveQueue(plan = number => waveLevel(number).groups, resume = 1, left) {
    let number = Math.max(0, resume - 1), group = 0, groups, upcoming, pending, began, firstAt, started, attempted, finishedAt = -Infinity;
    let upcomingNumber, more = false;
    const stats = { planned: 0, spawned: 0, pending: 0, excluded: { candidate: 0, tile: 0, outside: 0 } };
    function next(wanted = number + 1) {
      if (wanted !== upcomingNumber || !upcoming) { upcomingNumber = wanted; upcoming = plan(wanted); }
      return upcoming;
    }
    const again = readLeft(left);
    if (again) {
      ({ number } = again);
      if (again.group !== undefined) {
        started = Boolean(again.started);
        groups = plan(started ? number : number + 1);
        ({ group } = again);
        firstAt = -(Number.isFinite(again.since) ? again.since : 0);
        const { length } = groups[group], waiting = again.waiting?.filter(i => Number.isSafeInteger(i) && i >= 0 && i < length);
        if (waiting?.length) {
          pending = waiting.map(i => ({ i, searched: 0, since: undefined }));
          stats.planned = stats.pending = pending.length;
          began = 0; attempted = false;
        }
      }
    }
    return {
      stats,
      /** 화면을 다시 열 때 이어 갈 진행. 무리를 보내는 중이 아니면 웨이브 번호만 남는다. */
      checkpoint: now => ({ number, ...(groups && { group, started: Boolean(started), ...(group === 1 && { since: Math.round(now - firstAt) }), ...(pending?.length && { waiting: pending.map(({ i }) => i) }) }) }),
      get number() { return number; },
      get level() { return waveLevel(number || 1); },
      get group() { return group; },
      upcoming: () => groups ? groups[group] : next()[0],
      /** 새 작전. 앱을 새로 켠 투입처럼 `from` 웨이브의 첫 무리부터 센다. */
      restart(from = 1) {
        number = from - 1; group = 0; more = false; finishedAt = -Infinity;
        groups = upcoming = pending = undefined;
        stats.pending = 0;
      },
      /** 전차가 다른 곳에서 다시 출발했다. 남은 적의 자리를 찾던 시간을 0부터 센다. */
      moved() { for (const entry of pending ?? []) { entry.searched = 0; entry.since = undefined; } },
      later: () => groups && group === 1 ? next(number + (started ? 1 : 2))[0] : (groups ?? next())[1],
      /** 이번 틱에 `most` 기를 내보내서 멈췄다. 남은 적은 다음 틱에 이어 보낸다. */
      get more() { return more; },
      /** `called` 는 웨이브가 보내지 않은 적이다. 등장 상한에는 들고, 다음 무리를 부를 때는 세지 않는다. */
      step(now, alive, spawn, prepared = true, most = Infinity, called = 0) {
        more = false;
        if (!groups) {
          if (alive - called > 3 || now < finishedAt + 4) return false;
          groups = next(); upcoming = undefined;
          group = 0; pending = undefined; started = false;
        }
        const units = groups[group];
        if (!pending) {
          if (group === 1 && alive - called >= groups[0].length / 2 && now < firstAt + 20) return false;
          if (alive + units.length > liveLimit) return false;
          pending = units.map((_, i) => ({ i, searched: 0, since: undefined }));
          stats.planned += units.length;
          stats.pending = units.length;
          began = now; attempted = false;
        }
        const slots = Array.isArray(prepared) ? prepared : undefined;
        if (alive + pending.length > liveLimit) return false;
        if (!attempted && now < began + 6 && (!prepared || slots?.some(slot => !slot.checked))) return false;
        attempted = true;
        const level = waveLevel(started ? number : number + 1);
        let waiting = 0, sent = 0;
        for (const entry of pending) {
          const { i } = entry, slot = slots?.[i];
          if (sent >= most) { pending[waiting++] = entry; more = true; continue; }
          // 한 프레임에 한 자리씩만 살핀다. 아직 차례가 오지 않은 적은 남겨 둔다.
          if (slot && !slot.checked) { pending[waiting++] = entry; continue; }
          if (spawn(units[i], level, i, units.length, started ? number : number + 1, group + 1)) {
            if (!started) { number++; started = true; }
            stats.spawned++;
            sent++;
            continue;
          }
          const reason = slot?.reason ?? 'candidate';
          if (reason === 'model' || reason === 'pool') {
            // 모형이나 사본이 돌아오기 전에는 위치 탐색에 쓸 6초를 소비하지 않는다.
            if (entry.since !== undefined) entry.searched += now - entry.since;
            entry.since = undefined;
          } else {
            entry.since ??= now;
            if (entry.searched + (now - entry.since) >= 6) {
              stats.excluded[reason]++;
              if (slot) slot.done = true;
              continue;
            }
          }
          pending[waiting++] = entry;
        }
        stats.pending = pending.length = waiting;
        if (waiting) return true;
        if (group === 0) { group = 1; pending = undefined; firstAt = now; }
        else { groups = undefined; finishedAt = now; }
        return true;
      },
    };
  }

  /** 단일 후보의 나라를 먼저 세고, 각 자리에 지금까지 가장 적게 나온 나라를 고른다. */
  function waveRoster(fleet, seed, number) {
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
  return { waveLevel, waveQueue, waveRoster };
}
