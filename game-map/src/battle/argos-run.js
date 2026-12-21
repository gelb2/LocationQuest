// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
export const scanDurationMs = 3000;
const planIds = ['short', 'middle', 'long'];
const key = 'lq-battle-argos';
export const insidePlace = (place, x, z) => Math.hypot(x - place.at[0], z - place.at[1]) <= place.radiusM;

export function argosRun(places, storage, send) {
  const visits = Object.create(null);
  const progress = { count: 0, visits };
  try {
    const saved = JSON.parse(storage?.getItem(key));
    if (Number.isSafeInteger(saved?.count) && saved.count >= 0) progress.count = saved.count;
    if (planIds.includes(saved?.lastPlan)) progress.lastPlan = saved.lastPlan;
    for (const { id } of places) if (Number.isSafeInteger(saved?.visits?.[id]) && saved.visits[id] > 0) visits[id] = saved.visits[id];
  } catch { /* 저장이 막힌 브라우저는 이번 전투에서만 기록한다. */ }

  const states = new Map(places.map(place => [place.id, { inside: false, scanned: false, since: Infinity }]));
  const save = () => { try { storage?.setItem(key, JSON.stringify(progress)); } catch {} };
  const event = (place, phase) => send('place', { id: place.id, tier: place.tier, phase });
  let water, bridge;
  return {
    progress,
    update(x, z, now, goal, reached, stopped) {
      for (const place of places) {
        const state = states.get(place.id), inside = insidePlace(place, x, z);
        if (inside !== state.inside) {
          state.inside = inside; state.scanned = false; state.since = Infinity;
          event(place, inside ? 'enter' : 'leave');
        }
        if (!inside || state.scanned) continue;
        if (place.tier === 'CORE') {
          const atStop = place.id === goal?.id ? reached : !place.final && Math.hypot(x - place.at[0], z - place.at[1]) < 9;
          if (!atStop || !stopped) { state.since = Infinity; continue; }
          state.since = Math.min(state.since, now);
          if (now - state.since < scanDurationMs) continue;
        }
        state.scanned = true;
        visits[place.id] = (visits[place.id] ?? 0) + 1;
        save(); event(place, 'scanned');
      }
    },
    scanned(id) { return states.get(id)?.scanned === true; },
    lap(plan) { progress.count++; progress.lastPlan = plan; save(); return progress.count; },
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

export function argosLaps(run, final, choose, send, activePlan) {
  let pending = false, completed = 0, rebooted = 0;
  function announce() { rebooted = completed; send('loop', { count: completed }); }
  return {
    arrived(stop) {
      if (stop.id !== final.id) return;
      completed = run.lap(activePlan());
      const order = choose();
      if (pending) { pending = false; announce(); }
      return order;
    },
    reboot(goal) {
      if (goal?.id === final.id && run.scanned(final.id)) pending = true;
      else if (completed > rebooted) announce();
    },
  };
}


export function argosSelection(preview, names, send) {
  let ticket = 0;
  return stops => {
    const request = ++ticket;
    if (!stops.length) return;
    const order = stops.slice();
    preview(order, async (_, distance) => {
      if (request !== ticket || !Number.isFinite(distance)) return;
      const labels = await names(order);
      if (request === ticket) send('route-selected', { stops: labels, km: Math.round(distance / 100) / 10 });
    });
  };
}
