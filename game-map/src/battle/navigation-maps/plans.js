// 정본: [목적지와 경유지](../../../../design/BATTLE-CANON.md#목적지와-경유지)
// 아르고스 임무에서 고르는 길의 단추와 길마다의 길이.
import { routeDistance } from '../argos-plans.js';
import { say, stopCount } from '../../shared/copy/index.js';

export function planChoices(plans, before, pick) {
  const panel = document.createElement('div'), planButtons = [];
  let planRequest = 0;
  panel.className = 'battle-route-plans'; panel.setAttribute('role', 'group'); panel.dataset.sayLabel = '경로'; panel.setAttribute('aria-label', say('경로'));
  before.before(panel);
  for (const plan of plans) {
    const select = document.createElement('button'), title = document.createElement('span'), stats = document.createElement('small');
    select.type = 'button'; title.dataset.say = plan.label; title.textContent = say(plan.label); stats.textContent = stopCount(plan.stops.length);
    select.append(title, stats); panel.append(select); planButtons.push({ plan, select, stats });
    select.addEventListener('click', () => pick(plan));
  }
  return {
    press(chosen) { for (const { plan, select } of planButtons) select.setAttribute('aria-pressed', String(chosen === plan.id)); },
    measure(nav, remaining, isOpen) {
      const wanted = ++planRequest;
      for (const { plan, stats } of planButtons) {
        const pending = remaining(plan.stops, plan.id);
        stats.textContent = stopCount(pending.length);
        nav.preview(pending, (_, length) => {
          if (wanted !== planRequest || !isOpen()) return;
          stats.textContent = (Number.isFinite(length) ? routeDistance(length) + ' · ' : '') + stopCount(pending.length);
        });
      }
    },
  };
}
