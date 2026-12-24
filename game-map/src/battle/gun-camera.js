// 정본: [표적과 건카메라](../../../design/BATTLE-CANON.md#표적과-건카메라)
import * as T from 'three';
import { field } from '../../../game-mode/src/field/hook.js';
import { gunDirector, gunTags } from './gun-director.js';
import { gunSignal, signalSize } from './gun-signal.js';
import { unitWarm } from './unit-warm.js';
import { panel } from './gun-camera/panel.js';
import { rendererState } from './gun-camera/renderer-state.js';
import { gunSet } from './gun-camera/set.js';
import { gunSubjects } from './gun-camera/subjects.js';
import { gunTrace } from './gun-camera/trace.js';
import { warmGunCamera } from './gun-camera/warm.js';
import { gunWatch } from './gun-camera/watch.js';

export function openGunCamera(renderer, mainCamera, flame, sprite, debug, apart = false) {
  const display = panel(renderer), director = gunDirector(), trace = gunTrace(director.view, debug), watch = gunWatch(director, mainCamera, trace);
  const set = gunSet(mainCamera), { scene, camera } = set, subjects = gunSubjects(set, flame, sprite, apart), state = rendererState(renderer);
  const picture = new T.WebGLRenderTarget(signalSize, signalSize, { depthTexture: new T.DepthTexture(signalSize, signalSize) });
  const signal = new T.WebGLRenderTarget(signalSize, signalSize, { depthBuffer: false });
  const crt = gunSignal(picture, signal);

  function photograph(view) {
    try {
      subjects.placeTarget(view);
      const distance = set.frame(view.target);
      renderer.setRenderTarget(picture);
      renderer.render(scene, camera);
      return distance;
    } finally {
      subjects.hide();
    }
  }
  function show(view, now) {
    renderer.setRenderTarget(null);
    renderer.autoClear = false;
    const at = display.onPicture();
    renderer.setViewport(at); renderer.setScissor(at); renderer.setScissorTest(true);
    const text = view.phase === 'offline' ? (Math.floor((now - view.since) * 6) % 2 ? '' : 'OFFLINE') : gunTags[view.source];
    crt.draw(renderer, text);
  }

  // 표적 그림은 두 장에 한 번 찍는다. 띄우는 것이 바뀌면 그 장에서 바로 찍는다.
  let last, lastSource, lastRank, lastPhase, alternate = false;
  return {
    counts: subjects.counts,
    unitWarm: () => unitWarm(renderer, scene, picture, camera),
    warm: prepare => warmGunCamera({ renderer, state, set, subjects, picture, crt, flame, sprite }, prepare),
    draw() {
      const now = field.clock, view = watch.choose(now);
      const signalChanged = last !== view.target || lastPhase !== view.phase;
      if (last !== view.target || lastSource !== view.source || lastRank !== view.rank) trace.changed(now);
      last = view.target; lastSource = view.source; lastRank = view.rank; lastPhase = view.phase;
      trace.shown(false);
      if (view.phase === 'hidden' || !display.viewport.z) { alternate = false; return; }
      alternate = signalChanged || !alternate;
      state.save();
      try {
        renderer.autoClear = true;
        if (alternate && view.phase !== 'lost') {
          const live = view.phase === 'blast' || view.phase === 'live' && !director.switching();
          const distance = live ? photograph(view) : 1;
          crt.bake(renderer, now, live, view.target.kind === 'air', distance);
        }
        show(view, now);
        trace.shown(true);
      } finally { state.restore(); }
    },
    dispose() {
      watch.dispose(); trace.dispose();
      display.dispose(); crt.dispose(); picture.dispose(); picture.depthTexture.dispose(); signal.dispose();
      set.dispose();
    },
  };
}
