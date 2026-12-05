// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// Draws the ground plan off the page's thread. The scene's own bytes come in, the pixels and the street picture go back.
import { sceneFromBytes } from '../mapped/load-scene.js';
import { drawPlan } from './terrain-mask.js';
import { woodland } from '../mapped/woodland.js';

let region;
onmessage = ({ data: { id, scene, ring, landmarks, width, streets, bounds } }) => {
  try {
    if (scene) region = scene;
    // The page adds the current mission and visited places to the scene; no trees are planted on them.
    const data = { ...sceneFromBytes(region, ring), places: { landmarks } };
    const { pixels, built, plan } = drawPlan(data, width, streets, bounds);
    const picture = plan.transferToImageBitmap();
    // The plan works the woodland out anyway. The page plants its trees from the same list.
    postMessage({ id, pixels, built, plan: picture, woods: woodland(data) }, [pixels.buffer, built.buffer, picture]);
  } catch (error) {
    postMessage({ id, error: String(error?.message ?? error) });
  }
};
