// 정본: [공장 도구](../../../../design/FACTORY-TOOLS-CANON.md#서울-건물-제작기)
import { Raycaster, Vector2, Vector3 } from 'three';
import { startEditorBridge } from '../editor-bridge.js';
import { boxOf } from '../../../../game-mode/src/landscape.js';

/** The building editor (editor=1) picks buildings, tries draft settings and moves the camera; it lies in the page that holds this one. */
export function buildingEditor({ canvas, world, cameras, ground, topAt, gate, lifetime }) {
  let picking = false;
  const ray = new Raycaster(), pointer = new Vector2();
  const bridge = startEditorBridge({ enabled: true, handlers: {
    pick: on => { picking = on; canvas.style.cursor = on ? 'crosshair' : ''; },
    draft: (key, settings, seq) => { if (!world.redraw(key, settings, seq)) bridge.drawn(key, seq, null); },
    look: (key, camera) => {
      const spot = world.buildingPoint?.(key);
      if (!spot || !camera) return;
      // `camera` is the photo's: bearing of the sight (north 0), distance away, eye height above the ground, height aimed at.
      const b = camera.bearing * Math.PI / 180, floor = ground(spot[0], spot[2]);
      const target = new Vector3(camera.target?.[0] ?? spot[0], floor + camera.aim, camera.target?.[2] ?? spot[2]);
      const eye = new Vector3(target.x - Math.sin(b) * camera.away, floor + camera.eye, target.z + Math.cos(b) * camera.away);
      cameras.focus({ point: [target.x, target.z], baseY: floor }, { target: target.toArray(), eye: eye.toArray(), exact: true });
      cameras.detailView?.();
      gate.mark();
    } } });
  world.onDrawn((key, seq, use) => { bridge.drawn(key, seq, use); gate.mark(); });
  canvas.addEventListener('pointerdown', event => {
    if (!picking) return;
    const box = boxOf(canvas);
    pointer.set((event.clientX - box.left) / box.width * 2 - 1, -((event.clientY - box.top) / box.height * 2 - 1));
    ray.setFromCamera(pointer, cameras.camera);
    // Walk along the sight until it goes below the top of what stands there.
    for (let t = 1; t < 4000; t += 1.5) {
      const at = ray.ray.at(t, new Vector3()), top = topAt(at.x, at.z);
      if (at.y < top || at.y < ground(at.x, at.z)) {
        const found = world.buildingAt(at.x, at.z);
        if (found) { bridge.picked(found, [at.x, at.y, at.z], world.tileOf(found)); picking = false; event.stopPropagation(); }
        break;
      }
    }
  }, true);
  lifetime.defer(bridge.close);
}
