// 정본: [무장고](../../../design/BATTLE-CANON.md#무장고)
// 전투의 장면·카메라를 그대로 쓰는 무장고. 왼쪽은 전차, 오른쪽은 장착과 무기 값이다. 화면 요소와 듣는 것은 mountArmory 에서 한 번 만든다.
import { relabel } from '../shared/copy/index.js';
import { armoryPanel } from './armory-panel.js';
import { armoryTank } from './armory-tank.js';
import { armoryView } from './armory-view.js';
import './armory.css';

export function mountArmory({ state, apply, field, late, camera, canvas, draw, pulse, tank, turret, gun, pod, modules, hardpoints, highlight, glow, hidden = [], cover }) {
  const scope = new AbortController(), { signal } = scope;
  let showing = false, last, stale = 0, done;
  const body = armoryTank({ turret, gun, modules, hardpoints, highlight, glow, hidden });
  const panel = armoryPanel({ state, hardpoints, signal, show, lookFixed: id => id === 'main' ? view.focus(gun, 0) : view.focus(pod, .9), lookSlot: point => view.focusSlot(point) });
  const { dialog, find } = panel;
  const view = armoryView({ stage: find('.armory-stage'), canvas, camera, late, field, tank, turret, signal, centred: () => { stale = 2; } });

  function show() {
    apply(panel.loadout());
    body.collect();
    render();
  }
  function render() {
    panel.render();
    body.mark(panel.slot, showing);
  }

  function frame(now) {
    if (!showing) return;
    const dt = last === undefined ? 0 : Math.min(.05, Math.max(0, (now - last) / 1000));
    last = now;
    pulse(now);
    body.drift(dt);
    tank.updateMatrixWorld();
    view.move(dt);
    draw();
  }

  function close() {
    if (!showing) return;
    showing = false;
    apply(state.record.loadout);
    body.restore();
    view.leave();
    document.body.removeAttribute('data-armory');
    canvas.classList.remove('armory-canvas');
    stale = 2;
    draw();
    state.flush();
    done?.(); done = undefined;
  }
  dialog.addEventListener('close', close, { signal });
  panel.choose(find('[data-close]'), () => dialog.close());
  panel.choose(find('[data-route]'), () => dialog.close());
  addEventListener('lq:language', () => { relabel(dialog); if (showing) render(); }, { signal });
  document.body.append(dialog);
  relabel(dialog);

  return {
    get showing() { return showing; },
    /** 무장고를 연 동안과 닫은 직후의 그림을 다시 그려야 하는지. */
    redraw() { return showing || stale > 0 && stale-- > 0; },
    frame,
    /** 닫힐 때 끝난다. */
    open({ tabs = false } = {}) {
      if (showing) return Promise.resolve();
      showing = true;
      state.refresh();
      last = undefined;
      body.collect();
      body.keep();
      view.open();
      cover?.();
      find('.armory-tabs').hidden = !tabs;
      find('h2').hidden = tabs;
      panel.reset();
      document.body.setAttribute('data-armory', '');
      canvas.classList.add('armory-canvas');
      relabel(dialog);
      dialog.showModal();
      show();
      view.centre();
      state.flush();
      frame(performance.now());
      return new Promise(resolve => { done = resolve; });
    },
    shut() { dialog.close(); close(); },
    dispose() {
      if (showing) { dialog.close(); close(); }
      scope.abort();
      view.dispose();
      dialog.remove();
    },
  };
}
