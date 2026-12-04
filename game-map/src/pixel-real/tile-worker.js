import { drawTile } from './tile.js';
import { pixelWorld } from './world.js';

let world;
addEventListener('message', ({ data: { scene, key, tile } }) => {
  if (scene) {
    world = pixelWorld(scene);
    return;
  }
  const { pixels, ripples } = drawTile(world, tile);
  postMessage({ key, pixels, ripples }, [pixels.buffer, ripples.buffer]);
});
