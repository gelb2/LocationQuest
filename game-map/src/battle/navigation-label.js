// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
import { placeName, say } from '../shared/copy/index.js';

// 한글과 한자는 한 칸, 로마자와 숫자는 반 칸 남짓이다.
function wide(text) {
  let sum = 0;
  for (let i = 0; i < text.length; i++) sum += text.charCodeAt(i) < 0x250 ? .58 : 1;
  return sum;
}

/** 두 줄로 나눈 태블릿에서 넓은 줄의 폭(em). 글자마다 어림한 폭에 화살표와 사이의 자리를 더한다. */
export const routeWidth = (here, scan, goal, range, final) => Math.max(
  wide(here) + (scan ? wide(scan) + .42 : 0),
  goal ? wide(goal) + 1.6 + wide(range) + (final ? .76 * wide(final) + .72 : 0) : 0);

export function locationLabel(row) {
  const here = row.querySelector('.battle-here'), prior = row.querySelector('.battle-prior');
  const next = row.querySelector('.battle-next'), goal = row.querySelector('.battle-goal'), scan = row.querySelector('.battle-scan');
  const distance = row.querySelector('.battle-range'), final = row.querySelector('.battle-final'), reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let current = '', destination = '', remaining = -1, chars = 0, span = 0, enter, leave, last = '', scanning = false;

  return (name, target, tenth, end = '', held = false) => {
    name = placeName(name); target = placeName(target); end = placeName(end);
    if (held) name = target;
    if (held || target === name) target = '';
    if (!target) { tenth = -1; end = ''; }
    if (name === current && target === destination && tenth === remaining && end === last && held === scanning) return;
    if (name !== current) {
      enter?.cancel(); leave?.cancel();
      prior.textContent = current;
      here.textContent = name;
      if (current && name && !held && !reduced.matches) {
        enter = here.animate([{ opacity: 0 }, { opacity: 1 }], 300);
        leave = prior.animate([{ opacity: 1 }, { opacity: 0 }], 300);
      }
      current = name;
      row.hidden = !name;
    }
    if (held !== scanning) scan.hidden = !(scanning = held);
    if (target !== destination) {
      if (target && target === prior.textContent) leave?.cancel();
      destination = target;
      goal.textContent = target;
      next.hidden = !target;
    }
    if (tenth !== remaining) {
      remaining = tenth;
      distance.textContent = tenth < 0 ? '' : (tenth / 10).toFixed(1) + 'km';
    }
    if (last !== end) {
      last = end; final.hidden = !end; final.textContent = end ? say('최종 {NAME}', { NAME: end }) : '';
    }
    const letters = Math.ceil(wide(name) + (target ? wide(target) + distance.textContent.length + 3 : 0) + (end ? wide(final.textContent) + 1 : 0) + (scanning ? wide(scan.textContent) + 1 : 0));
    if (letters !== chars) row.style.setProperty('--battle-location-chars', chars = letters);
    const widest = Math.ceil(10 * routeWidth(name, scanning ? scan.textContent : '', target, distance.textContent, final.textContent)) / 10;
    if (widest !== span) row.style.setProperty('--battle-route-width', span = widest);
  };
}
