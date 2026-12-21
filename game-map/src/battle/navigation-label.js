// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
export function locationLabel(row) {
  const here = row.querySelector('.battle-here'), prior = row.querySelector('.battle-prior');
  const next = row.querySelector('.battle-next'), goal = row.querySelector('.battle-goal');
  const distance = row.querySelector('.battle-range'), final = row.querySelector('.battle-final'), reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let current = '', destination = '', remaining = -1, chars = 0, enter, leave, last = '';

  return (name, target, tenth, end = '') => {
    if (name === current && target === destination && tenth === remaining && end === last) return;
    if (name !== current) {
      enter?.cancel(); leave?.cancel();
      prior.textContent = current;
      here.textContent = name;
      if (current && name && !reduced.matches) {
        enter = here.animate([{ opacity: 0 }, { opacity: 1 }], 300);
        leave = prior.animate([{ opacity: 1 }, { opacity: 0 }], 300);
      }
      current = name;
      row.hidden = !name;
    }
    if (target !== destination) {
      destination = target;
      goal.textContent = target;
      next.hidden = !target;
    }
    if (tenth !== remaining) {
      remaining = tenth;
      distance.textContent = tenth < 0 ? '' : (tenth / 10).toFixed(1) + 'km';
    }
    if (last !== end) {
      last = end; final.hidden = !end; final.textContent = end ? '최종 ' + end : '';
    }
    const letters = name.length + (target ? target.length + distance.textContent.length + 3 : 0) + (end ? end.length + 4 : 0);
    if (letters !== chars) row.style.setProperty('--battle-location-chars', chars = letters);
  };
}
