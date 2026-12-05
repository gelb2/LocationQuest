// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import * as THREE from 'three';
import { drawPlan, planLayout } from './terrain-mask.js';
import { dropOnUpload } from '../webgl-resources.js';
import { knownWoodland } from '../mapped/woodland.js';

let worker, asked = 0;
const waiting = new Map();
function planWorker() {
  if (worker !== undefined) return worker;
  try {
    if (typeof OffscreenCanvas !== 'function' || !new OffscreenCanvas(1, 1).getContext('2d')) return worker = null;
    worker = new Worker(new URL('./plan-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => { const job = waiting.get(data.id); waiting.delete(data.id); if (data.error) job.reject(new Error(data.error)); else job.resolve(data); };
    worker.onerror = event => { event.preventDefault(); for (const job of waiting.values()) job.reject(new Error('지면 평면도를 그리지 못했습니다.')); waiting.clear(); worker.terminate(); worker = null; };
  } catch {
    worker = null;
  }
  return worker;
}

/** Lets the worker go once no plan is left to draw. */
export function closePlanWorker() {
  if (worker) worker.terminate();
  worker = undefined;
  waiting.clear();
}

function drawn(data, width, streets, bounds, bytes) {
  const thread = bytes && planWorker();
  if (!thread) return Promise.resolve().then(() => drawPlan(data, width, streets, bounds));
  const id = ++asked;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    // The scene's bytes go once; a later plan of the same scene sends only its surroundings.
    const buffers = [bytes.scene, bytes.ring].flatMap(part => part ? Object.values(part.layers).map(layer => layer.buffer) : []);
    const landmarks = data.places.landmarks.map(({ point, live }) => ({ point, live }));
    thread.postMessage({ id, scene: bytes.scene, ring: bytes.ring, landmarks, width, streets, bounds }, buffers);
  }).catch(() => drawPlan(data, width, streets, bounds));
}

/** The textures of the ground plan over `bounds`, made at once and filled when the drawing arrives (`ready`).
 * `bytes` are the scene's layers as they arrived ({ scene, ring }); with them the drawing happens in a worker. */
export function planTextures(data, width, streets, anisotropy, bounds = data.manifest.bounds, bytes) {
  const { area, height, planTexel } = planLayout(width, streets, bounds);
  const mask = () => {
    const texture = new THREE.DataTexture(null, width, height);
    texture.magFilter = texture.minFilter = THREE.LinearFilter;
    return dropOnUpload(texture);
  };
  const texture = mask(), paved = mask(), plan = dropOnUpload(new THREE.Texture());
  plan.flipY = false;
  plan.anisotropy = anisotropy;
  const ready = drawn(data, width, streets, bounds, bytes).then(({ pixels, built, plan: picture, woods }) => {
    texture.image = { data: pixels, width, height };
    paved.image = { data: built, width, height };
    plan.image = picture;
    for (const each of [texture, paved, plan]) each.needsUpdate = true;
    if (woods) knownWoodland(data, woods);
  });
  return { texture, area: new THREE.Vector4(...area), paved, plan, planTexel, ready };
}
