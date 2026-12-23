// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 표본은 브라우저 밖에서 쓴다. 프레임이 멎어도 마지막으로 받은 게임 시각과 위치를 구분할 수 있다.
// 자동 조종이 길을 다시 찾는 거리와 시간을 쓴다. 조작이나 합격 기준에는 관여하지 않는다.
export function watchRoad() {
  let from, blocked;
  return async (row, inspect) => {
    if (!from || row.clock < from.clock || Math.hypot(row.x - from.x, row.z - from.z) >= 3) {
      from = { clock: row.clock, x: row.x, z: row.z };
      blocked = undefined;
    } else if (row.clock - from.clock >= 20) {
      if (!blocked || row.clock - blocked.clock >= 120) {
        blocked = { clock: row.clock, ...await inspect() };
      }
      row.road = { ...blocked, since: from.clock };
    }
  };
}

export function inspectRoad(battle = window.__battle) {
  const { field, view, world } = battle;
  const { x, z } = view.tank, yaw = field.travelYaw();
  const at = d => {
    const a = x + d * Math.sin(yaw), b = z + d * Math.cos(yaw);
    const id = world.frame.at(a, b);
    return { id, state: field.tiles.get(id)?.state ?? null, ready: field.ready2(a, b) };
  };
  const kept = [];
  for (const tile of field.tiles.values()) if (field.keepRuins(tile)) kept.push(tile.id);
  return { x, z, here: at(0), ahead: at(18), kept, tiles: [...field.tiles.keys()],
    holding: field.navigation.holding, planning: field.navigation.planning,
    remaining: field.navigation.remaining, manual: field.driven() };
}

export function routeMemory(monitor, write, now = Date.now) {
  const began = now();
  let last = null, pending, timer;
  function position(row) {
    const { tick, clock, frame, x, z, driven, plan, loops, memory, road } = row;
    last = { ms: now() - began, tick, clock, frame, x, z, driven, plan, loops, memory, road, surface: row.trail?.surface };
  }
  function sample() {
    if (pending) return pending;
    const ms = now() - began, game = last;
    pending = monitor.sample({ memoryOnly: true })
      .then(({ pids }) => write({ ms, game, pids }), () => write({ ms, game, pids: null }))
      .finally(() => { pending = null; });
    return pending;
  }
  let failure;
  function poll() {
    sample().catch(error => { failure = error; clearInterval(timer); });
  }
  return {
    position, sample,
    start() {
      timer = setInterval(poll, 4000);
      timer.unref();
      poll();
    },
    async stop() {
      clearInterval(timer);
      await pending;
      if (failure) throw failure;
      await sample();
    },
  };
}

// 데스크톱 주행의 상한. 한 번 튀는 표본이 아니라 달리는 동안 계속 늘어나는 것을 잡는다.
export const memoryLimits = { webPeakMiB: 4096, webGrowthMiB: 768 };

/** 출발한 뒤의 표본만 본다. 앞 4분의 1과 뒤 4분의 1의 중앙값 차이가 증가량이다. */
export function judgeMemory(samples, limits = memoryLimits) {
  const rows = samples.filter(row => row.game?.driven > 0 && row.pids).map(row => row.pids.filter(({ role }) => role === 'web'));
  // 같은 맥에서 도는 다른 검사의 페이지도 목록에 섞인다. 주행 내내 떠 있는 페이지가 있으면 그것만 보고, 없으면(페이지가 다시 열렸으면) 모두 본다.
  const whole = new Set((rows[0] ?? []).map(({ pid }) => pid).filter(pid => rows.every(row => row.some(item => item.pid === pid))));
  const web = rows.map(row => Math.max(0, ...row.filter(({ pid }) => !whole.size || whole.has(pid)).map(({ footprintBytes }) => footprintBytes ?? 0)) / 2 ** 20).filter(Boolean);
  if (web.length < 8) return { samples: web.length, problems: ['주행 중 메모리 표본이 8개보다 적습니다.'] };
  const middle = list => list.toSorted((a, b) => a - b)[list.length >> 1], part = web.length >> 2;
  const peakMiB = Math.round(Math.max(...web)), growthMiB = Math.round(middle(web.slice(-part)) - middle(web.slice(0, part)));
  const problems = [];
  if (peakMiB > limits.webPeakMiB) problems.push(`페이지 메모리 최고 ${peakMiB}MiB · 상한 ${limits.webPeakMiB}MiB`);
  if (growthMiB > limits.webGrowthMiB) problems.push(`주행 중 페이지 메모리 증가 ${growthMiB}MiB · 상한 ${limits.webGrowthMiB}MiB`);
  return { samples: web.length, peakMiB, growthMiB, problems };
}
