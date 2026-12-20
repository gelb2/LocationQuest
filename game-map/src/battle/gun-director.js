export const gunTags = {
  main: '', pod: 'POD // MISSILE', kashtan: 'AUX // KASHTAN CIWS',
  cram: 'AUX // C-RAM', hmg: 'AUX // HMG', agl: 'AUX // AGL',
};

export function gunPriority(source, target, inside, share) {
  if (!target?.alive || (inside && share >= .12)) return 0;
  if (source === 'main' || source === 'pod') return 1;
  if (source === 'kashtan' || source === 'cram') return target.kind === 'air' ? 2 : 0;
  if (source === 'hmg' || source === 'agl') return !inside && target.kind !== 'air' ? 3 : 0;
  return 0;
}

export function gunDirector() {
  const view = { target: null, source: '', rank: 0, opened: 0, since: 0, phase: 'hidden' };
  let candidate, source, rank, clock, continuing;
  function phase(next, since = clock) {
    view.phase = next;
    view.since = since;
  }

  return {
    view,
    begin(now) {
      clock = now;
      candidate = null; source = ''; rank = 0;
      continuing = false;
    },
    offer(from, target, inside, share, request = true) {
      const priority = gunPriority(from, target, inside, share);
      if (!priority) return;
      if (target === view.target && from === view.source && view.phase !== 'lost') {
        continuing = true;
        return;
      }
      if (!request || (rank && rank <= priority)) return;
      candidate = target; source = from; rank = priority;
    },
    finish() {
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

      const held = view.target && view.phase !== 'lost' && clock - view.opened < 2;
      if (view.phase === 'noise' && clock - view.opened >= .15) phase('live');
      if (candidate && (!held || rank < view.rank)) {
        const tune = candidate !== view.target || view.phase === 'lost';
        if (tune || source !== view.source) view.opened = clock;
        if (tune) phase('noise');
        view.target = candidate; view.source = source; view.rank = rank;
      } else if (!continuing && !held && view.target && view.phase !== 'lost') {
        phase('lost');
      }
      if (view.phase === 'lost' && clock - view.since >= .3) {
        view.target = null;
        phase('hidden');
      }
      return view;
    },
  };
}
