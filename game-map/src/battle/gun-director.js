export const gunTags = {
  main: '', pod: 'POD // MISSILE', kashtan: 'AUX // KASHTAN CIWS',
  cram: 'AUX // C-RAM', hmg: 'AUX // HMG', agl: 'AUX // AGL',
};

export function gunPriority(source, target, inside, share, engaging = true) {
  if (!target?.alive || !Object.hasOwn(gunTags, source)) return 0;
  if (!engaging || (inside && share >= .12)) return 4;
  if (source === 'main' || source === 'pod') return 1;
  if (source === 'kashtan' || source === 'cram') return target.kind === 'air' ? 2 : 4;
  return !inside && target.kind !== 'air' ? 3 : 4;
}

function prefer(choice, source, rank) {
  return !choice.rank || rank < choice.rank || (rank === 4 && choice.rank === 4 && choice.source === 'main' && source !== 'main');
}

export function gunDirector() {
  const view = { target: null, source: '', rank: 0, opened: 0, since: 0, phase: 'hidden', aimed: false };
  const best = { target: null, source: '', rank: 0 }, next = { ...best };
  let clock, continuing;
  function phase(next, since = clock) {
    view.phase = next;
    view.since = since;
  }
  function tune(choice) {
    const retune = choice.target !== view.target || view.phase === 'lost';
    if (retune) phase('noise');
    if (retune || choice.source !== view.source) view.opened = clock;
    view.target = choice.target; view.source = choice.source; view.rank = choice.rank;
  }

  return {
    view,
    begin(now) {
      clock = now;
      best.rank = next.rank = continuing = 0;
      best.target = next.target = null;
    },
    drop() { view.target = null; view.source = ''; view.rank = 0; phase('hidden'); },
    offer(source, target, rank, request = true) {
      if (!rank) return;
      if (prefer(best, source, rank)) {
        best.target = target; best.source = source; best.rank = rank;
      }
      if (target === view.target && source === view.source) continuing = rank;
      else if (request && prefer(next, source, rank)) {
        next.target = target; next.source = source; next.rank = rank;
      }
    },
    finish() {
      view.aimed = Boolean(best.rank);
      if (view.phase === 'blast' && clock - view.since >= .8) phase('offline', view.since + .8);
      if (view.phase === 'offline' && clock - view.since >= 2) {
        view.target = null;
        phase('hidden');
      }
      if (view.phase === 'blast' || view.phase === 'offline') return view;
      if (view.target && !view.target.alive && view.phase !== 'lost') {
        phase('blast');
        return view;
      }

      if (!best.rank) {
        if (view.target && view.phase !== 'lost') phase('lost');
        if (view.phase === 'lost' && clock - view.since >= .3) {
          view.target = null;
          phase('hidden');
        }
        return view;
      }
      if (view.phase === 'noise' && clock - view.since >= .15) phase('live');
      if (continuing) view.rank = continuing;
      const held = clock - view.opened < 2;
      const nextAfterHold = next.rank < 4 || (view.rank === 4 && next.source !== 'main');
      if (!view.target || view.phase === 'lost' || (view.rank === 4 && best.rank < 4)) tune(best);
      else if (next.rank && (next.rank < view.rank || (!held && nextAfterHold))) tune(next);
      else if (!held && (!continuing || view.rank === 4)) tune(best);
      return view;
    },
  };
}
