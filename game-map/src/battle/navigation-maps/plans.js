// 정본: [목적지와 경유지](../../../../design/BATTLE-CANON.md#목적지와-경유지)
// 아르고스 임무에서 고르는 길의 단추와 길마다의 길이.
import { routeDistance } from '../argos-plans.js';
import { say, stopCount } from '../../shared/copy/index.js';
import { courseTitle } from '../course-title.js';

export function planChoices(plans, before, pick) {
  const panel = document.createElement('div'), planButtons = [];
  let request;
  panel.className = 'battle-route-plans'; panel.setAttribute('role', 'group'); panel.dataset.sayLabel = '경로'; panel.setAttribute('aria-label', say('경로'));
  before.before(panel);
  for (const plan of plans) {
    const select = document.createElement('button'), title = document.createElement('span'), stats = document.createElement('small');
    select.type = 'button'; courseTitle(title, plan); stats.textContent = stopCount(plan.stops.length);
    select.append(title, stats); panel.append(select); planButtons.push({ plan, select, stats });
    select.addEventListener('click', () => pick(plan));
  }
  return {
    press(chosen) { for (const { plan, select } of planButtons) select.setAttribute('aria-pressed', String(chosen === plan.id)); },
    cancel() { request?.abort(); request = undefined; },
    measure(nav, departing, isOpen) {
      request?.abort();
      request = new AbortController();
      const { signal } = request;
      for (const { plan, stats } of planButtons) {
        const pending = departing(plan.stops);
        const count = stopCount(pending.length);
        stats.textContent = count;
        nav.previewDistance(pending, length => {
          if (signal.aborted || !isOpen()) return;
          stats.textContent = (Number.isFinite(length) ? routeDistance(length) + ' · ' : '') + count;
        }, signal);
      }
    },
  };
}
