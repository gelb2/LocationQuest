// 정본: [표적과 건카메라](../../../design/BATTLE-CANON.md#표적과-건카메라)
export const gunTags = {
  main: '', pod: 'POD // MISSILE', kashtan: 'AUX // KASHTAN CIWS',
  cram: 'AUX // C-RAM', hmg: 'AUX // HMG', agl: 'AUX // AGL', losat: 'AUX // LOSAT', mlrs: 'AUX // MLRS',
  autocannon30: 'AUX // 30MM CANNON', mortar120: 'AUX // 120MM MORTAR', flak20: 'AUX // 20MM FLAK',
  tomahawk: 'AUX // TOMAHAWK', locaas: 'AUX // LOCAAS', harop: 'AUX // HAROP',
};
export const airGuns = new Set(['kashtan', 'cram', 'flak20']);

export function gunPriority(source, target, inside, share, engaging = true) {
  if (!target?.alive || !Object.hasOwn(gunTags, source)) return 0;
  if (!engaging || (inside && share >= .12)) return 4;
  if (source === 'main' || source === 'pod') return 1;
  if (airGuns.has(source)) return target.kind === 'air' ? 2 : 4;
  return !inside && target.kind !== 'air' ? 3 : 4;
}

function prefer(choice, source, rank) {
  return !choice.rank || rank < choice.rank || (rank === 4 && choice.rank === 4 && choice.source === 'main' && source !== 'main');
}

export function gunDirector() {
  const view = { target: null, source: '', rank: 0, opened: 0, since: 0, switched: -Infinity, phase: 'hidden', aimed: false };
  const best = { target: null, source: '', rank: 0 }, next = { ...best }, primary = { target: null, source: 'main', rank: 1 };
  let clock, continuing;
  function phase(next, since = clock) {
    view.phase = next;
    view.since = since;
  }
  function tune({ target, source, rank }) {
    const retune = target !== view.target || view.phase !== 'live';
    if (view.target && target !== view.target) view.switched = clock;
    if (retune) phase('live');
    if (retune || source !== view.source) view.opened = clock;
    view.target = target; view.source = source; view.rank = rank;
  }

  function hide() {
    view.target = null; view.source = ''; view.rank = 0;
    phase('hidden');
  }

  return {
    view,
    /** 다른 적으로 막 바꿔 잡음을 내보내는 0.15초인지. */
    switching: () => view.phase === 'live' && clock >= view.switched && clock - view.switched < .15,
    begin(now) {
      clock = now;
      best.rank = next.rank = continuing = 0;
      best.target = next.target = null;
    },
    offer(source, target, rank, request = true) {
      if (!rank) return;
      if (prefer(best, source, rank)) {
        best.target = target; best.source = source; best.rank = rank;
      }
      // 같은 부포 두 문이 한 적을 겨누면 더 급한 순위를 남긴다.
      if (target === view.target && source === view.source) {
        if (!continuing || rank < continuing) continuing = rank;
      } else if (request && prefer(next, source, rank)) {
        next.target = target; next.source = source; next.rank = rank;
      }
    },
    finish(locked) {
      view.aimed = Boolean(locked || best.rank);
      if (locked) {
        if (view.target !== locked || view.phase !== 'live' || view.source !== 'main') {
          primary.target = locked; tune(primary); primary.target = null;
        }
        return view;
      }
      if (best.rank && (view.phase !== 'live' || !continuing)) {
        tune(best);
        return view;
      }
      if (view.phase === 'blast' && clock - view.since >= .8) phase('offline', view.since + .8);
      if (view.phase === 'offline' && clock - view.since >= 2) hide();
      if (view.phase === 'blast' || view.phase === 'offline') return view;
      if (view.target && !view.target.alive && view.phase !== 'lost') {
        phase('blast');
        return view;
      }

      if (!best.rank) {
        if (view.target && view.phase !== 'lost') phase('lost');
        if (view.phase === 'lost' && clock - view.since >= .3) hide();
        return view;
      }
      view.rank = continuing;
      const held = clock - view.opened < 2;
      const nextAfterHold = next.rank < 4 || (view.rank === 4 && next.source !== 'main');
      if (view.rank === 4 && best.rank < 4) tune(best);
      else if (next.rank && (next.rank < view.rank || (!held && nextAfterHold))) tune(next);
      else if (!held && view.rank === 4) tune(best);
      return view;
    },
  };
}
