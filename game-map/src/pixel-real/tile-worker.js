import { pixelRoutes } from './routes.js';
import { drawTile } from './tile.js';
import { pixelWorld } from './world.js';

let data, world;
addEventListener('message', ({ data: { scene, tile, key } }) => {
  if (scene) {
    data = scene;
    world = pixelWorld(data);
    postMessage({ ready: true });
  } else if (tile) {
    const drawn = drawTile(world, tile);
    postMessage({ key, ...drawn }, [drawn.pixels.buffer, drawn.cover.buffer, drawn.ripples.buffer]);
  } else postMessage({ routes: pixelRoutes(data, world.ground) });
});
