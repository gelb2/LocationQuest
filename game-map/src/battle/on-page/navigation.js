import { mapBuffers } from '../../mapped/buffer-pool.js';
import { mapModeAddress } from '../../mapped/mode-address.js';
import { reloadInFront, shouldReload, tellFailure } from '../../mapped/open-failure.js';
import { coverLoading } from '../../shared/loading-cover.js';
import { say } from '../../shared/copy/index.js';
import { goHome, standaloneMode } from '../../shared/entry-pass.js';
import { offerReload } from '../../shared/page-entry.js';
import { mountModeFade } from './mode-fade.js';

export function battleNavigation({ map, plan, field, intro, host, city, day, cover, close, stopKeeping, stopMusic, signal }) {
  const fade = intro.instead(mountModeFade());
  let active = false, switching = false;
  const address = center => mapModeAddress(location.search, city, map.view().opened, true, center);
  const home = document.getElementById('go-home');
  const page = globalThis.window ?? globalThis;
  const standalone = standaloneMode(page) === 'battle';
  if (standalone) {
    home.dataset.say = '작전 선택으로 돌아가기';
    home.textContent = say(home.dataset.say);
  }

  function leave(panel = {}) {
    if (signal.aborted) return;
    if (switching) return panel.failed?.();
    switching = true;
    try {
      stopKeeping();
      stopMusic();
      field.drop();
      panel.over?.();
    } finally {
      close();
      if (standalone) page.history.replaceState(null, '');
      void goHome(page);
    }
  }

  async function deploy() {
    plan.begin();
    intro.wake();
    try {
      const operation = await plan.choose({
        center: () => undefined, cancelled: () => signal.aborted,
        cover, signal, immediate: () => intro.ready, launch: () => intro.begin(),
        map: { renderer: () => map.renderer, stage: () => map.renderer.mode, standing: () => map.finished(), tiled: () => undefined },
      });
      if (signal.aborted) return;
      if (!operation) return leave();
      switching = true;
      const center = plan.placeOf(operation, await plan.index()), { mode } = map.renderer;
      const record = () => history.replaceState({ ...history.state, argosOperation: operation, homeBehind: true }, '', address(center));
      await field.raise(mode, { at: map.frame().point(center[1], center[0]), progress: () => {}, operation, record });
      signal.throwIfAborted();
      await fade(() => map.renderer.snapshot(), day.night, seconds => mode.mix(true, seconds), function* begin() {
        signal.throwIfAborted();
        mode.setBattle(true);
        yield;
        signal.throwIfAborted();
        mode.beginBattle();
        active = true;
        host.dataset.mode = '3d';
        history.replaceState({ homeBehind: true, argosOperation: { ...operation, fresh: false } }, '', address(center));
      }, true);
    } catch (error) {
      if (signal.aborted) return;
      console.error(error);
      if (shouldReload(error)) return reloadInFront();
      offerReload({ title: '전투 화면을 열 수 없습니다.' });
      document.getElementById('go-home').hidden = false;
      tellFailure('battle_failed');
    } finally {
      try { if (!signal.aborted) plan.end(map.views()); }
      finally {
        plan.release();
        intro.dispose();
        field.over();
        if (!signal.aborted) mapBuffers.trimSurplus();
        switching = false;
      }
    }
  }

  async function resortie({ operation, failed }) {
    if (!active || switching || map.loading) return failed?.();
    switching = true;
    const shade = coverLoading(true, true);
    try { await map.renderer.mode.resortie(operation, shade); }
    catch (error) {
      console.error(error);
      shade?.close();
      failed?.();
    } finally { shade?.close(); switching = false; }
  }

  home.addEventListener('click', () => leave(), { signal });
  addEventListener('lq:argos-resortie', ({ detail }) => resortie(detail), { signal });
  addEventListener('lq:argos-leave', ({ detail: { to, ...panel } }) => to === 'home' ? leave(panel) : panel.failed?.(), { signal });
  return {
    deploy,
    get active() { return active; },
    get switching() { return switching; },
    recovered() { active = true; },
  };
}
