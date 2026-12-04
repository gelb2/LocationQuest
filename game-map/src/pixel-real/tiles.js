export const tileSize = 192;
const kept = 90;

/** The finished tiles and the worker that draws them, one at a time and nearest to the middle first. */
export function pixelTiles(data, arrived) {
  const worker = new Worker(new URL('./tile-worker.js', import.meta.url), { type: 'module' }), tiles = new Map();
  let drawing, wanted = [];
  worker.postMessage({ scene: data });
  worker.addEventListener('message', ({ data: { key, pixels, ripples } }) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = tileSize;
    canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer), tileSize, tileSize), 0, 0);
    tiles.set(key, { canvas, ripples });
    if (tiles.size > kept) tiles.delete(tiles.keys().next().value);
    drawing = undefined;
    next();
    arrived();
  });

  function next() {
    if (drawing !== undefined) return;
    const tile = wanted.find(item => !tiles.has(item.key));
    if (!tile) return;
    drawing = tile.key;
    worker.postMessage({ key: tile.key, tile: { metres: tile.metres, dusk: tile.dusk, left: tile.col * tileSize, top: tile.row * tileSize, width: tileSize, height: tileSize } });
  }

  return {
    /** Tiles that cover a picture of this size. Those just outside are drawn last. */
    cover(left, top, width, height, metres, dusk) {
      const list = [], middle = [left + width / 2, top + height / 2], margin = tileSize / 2;
      for (let col = Math.floor((left - margin) / tileSize); col * tileSize < left + width + margin; col++) for (let row = Math.floor((top - margin) / tileSize); row * tileSize < top + height + margin; row++) {
        const x = col * tileSize - left, y = row * tileSize - top, seen = x < width && y < height && x > -tileSize && y > -tileSize;
        list.push({ key: [metres, dusk, col, row].join(), metres, dusk, col, row, x, y, seen, far: Math.hypot(left + x + tileSize / 2 - middle[0], top + y + tileSize / 2 - middle[1]) + (seen ? 0 : 1e5) });
      }
      wanted = list.sort((a, b) => a.far - b.far);
      next();
      return wanted.filter(item => item.seen);
    },
    get(key) {
      const tile = tiles.get(key);
      if (tile) {
        // The last one used is dropped last.
        tiles.delete(key);
        tiles.set(key, tile);
      }
      return tile;
    },
    stop: () => worker.terminate(),
  };
}
