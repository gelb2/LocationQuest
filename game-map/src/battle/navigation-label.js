export function locationLabel(row) {
  const here = row.querySelector('.battle-here'), prior = row.querySelector('.battle-prior');
  const next = row.querySelector('.battle-next'), goal = row.querySelector('.battle-goal');
  const distance = row.querySelector('.battle-range'), reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let current = '', destination = '', remaining = -1, chars = 0, enter, leave;

  return (name, target, tenth) => {
    if (name === current && target === destination && tenth === remaining) return;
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
    const letters = name.length + (target ? target.length + distance.textContent.length + 3 : 0);
    if (letters !== chars) row.style.setProperty('--battle-location-chars', chars = letters);
  };
}
