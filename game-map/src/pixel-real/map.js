// 정본: [2D 지도와 핀](../../../design/GRAPHICS-RENDERING-CANON.md#2d-지도와-핀)
import { say } from '../shared/copy/index.js';
import { isDark } from '../mapped/day-time.js';
import { runFrames } from '../mapped/frame-loop.js';
import { groundSampler } from '../mapped/spatial.js';
import { openingPlaces, pixelCamera } from './camera.js';
import { openCity } from './city-ground.js';
import { drawLife } from './life.js';
import { pixelMarkers } from './markers.js';
import { pixelPointer } from './pointer.js';
import { drawRoute } from './route.js';
import { pixelTiles, tileSize } from './tiles.js';
import { boxOf } from '../../../game-mode/src/landscape.js';

const tick = 83;

/** Screen pixels for one pixel of the picture. Always a whole number, so every pixel is the same square. */
const unitFor = (width, ratio) => Math.max(ratio >= 2.6 ? 4 : ratio >= 1.5 ? 3 : 2, Math.ceil(width * ratio / 760));

export async function makePixelScene(stage, data, select, { city, region }) {
  const canvas = document.createElement('canvas'), names = document.createElement('div'), ctx = canvas.getContext('2d', { alpha: false });
  canvas.className = 'real-pixel';
  canvas.dataset.sayLabel = '2D 지형';
  canvas.setAttribute('aria-label', say('2D 지형'));
  if (!ctx) throw new Error('2D 지도를 열 수 없습니다.');
  names.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none';
  // The whole city on the land tiles of the 3D map, in metres above the sea. A region counts its heights from its own river.
  const land = await openCity(city, data), heightOf = land ? place => land.known(...place.point) ?? place.baseY + land.datum : place => place.baseY;
  const priority = openingPlaces(city, region, data.places.landmarks).map(place => ({ ...place, baseY: heightOf(place) }));
  const ground = land?.ground ?? groundSampler(data.elevation), viewport = pixelCamera(canvas, land?.bounds ?? data.manifest.bounds, ground, data.manifest.focus, priority, land?.known), tiles = pixelTiles(data, () => { dirty = true; }, land);
  const markers = pixelMarkers(canvas, names, data.places.landmarks, select, heightOf), reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let route, active = null, dusk = false, dirty = true, last = -tick, scale = 1, before;

  function resize() {
    const box = boxOf(stage), ratio = devicePixelRatio || 1, unit = unitFor(box.width, ratio);
    scale = unit / ratio;
    canvas.width = Math.ceil(box.width / scale) + 1;
    canvas.height = Math.ceil(box.height / scale) + 1;
    canvas.style.width = canvas.width * scale + 'px';
    canvas.style.height = canvas.height * scale + 'px';
    before = undefined;
    dirty = true;
  }

  /** Keeps the last picture in view until the new tiles are drawn. */
  function keep() {
    const copy = document.createElement('canvas');
    copy.width = canvas.width;
    copy.height = canvas.height;
    copy.getContext('2d').drawImage(canvas, 0, 0);
    before = { copy, ...viewport.snapshot() };
    dirty = true;
  }

  function draw(time) {
    const camera = viewport.snapshot(), left = Math.floor(camera.left), top = Math.floor(camera.top), shift = [camera.left - left, camera.top - top];
    const project = (x, z, y) => { const [px, py] = camera.project(x, z, y); return [px + shift[0], py + shift[1]]; };
    const view = { ...camera, project }, seen = tiles.cover(left, top, canvas.width, canvas.height, camera.metres, dusk, camera.level), ready = seen.map(tile => ({ ...tile, drawn: tiles.get(tile.key) })), complete = ready.every(tile => tile.drawn);
    ctx.imageSmoothingEnabled = false;
    if (!complete) {
      ctx.fillStyle = dusk ? '#2c2f45' : '#8d9276';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      if (before) {
        const size = before.metres / camera.metres;
        ctx.drawImage(before.copy, before.left * size - left, before.top * size - top, before.copy.width * size, before.copy.height * size);
      }
    } else before = undefined;
    for (const { x, y, drawn } of ready) if (drawn) {
      ctx.drawImage(drawn.canvas, x, y);
      if (reduced) continue;
      ctx.fillStyle = dusk ? '#e8b98f' : '#dff3ea';
      const beat = Math.floor(time / 160);
      for (let index = 0; index < drawn.ripples.length; index += 5) if ((index * 7 + beat) % 30 < 4) ctx.fillRect(x + drawn.ripples[index] % tileSize, y + Math.floor(drawn.ripples[index] / tileSize), 2, 1);
    }
    const grid = new Map(ready.map(tile => [tile.col + ',' + tile.row, tile.drawn]));
    if (!reduced) for (const routes of tiles.routes()) drawLife(ctx, view, routes, time / 1000, dusk, (x, y) => {
      const px = x + left, py = y + top, col = Math.floor(px / tileSize), row = Math.floor(py / tileSize);
      return grid.get(col + ',' + row)?.cover[(py - row * tileSize) * tileSize + px - col * tileSize] !== 0;
    });
    drawRoute(ctx, view, route, ground, reduced ? 0 : time);
    markers.draw(ctx, view, active, reduced ? 0 : time, scale);
    // The rest of the movement is smaller than one pixel of the picture.
    const [dx, dy] = shift.map(part => -Math.round(part * scale * devicePixelRatio) / devicePixelRatio);
    canvas.style.transform = names.style.transform = `translate(${dx}px,${dy}px)`;
    canvas.dataset.drawn = complete ? 'yes' : 'no';
  }

  try {
    await tiles.ready;
  } catch (error) {
    tiles.stop();
    throw error;
  }
  stage.append(canvas, names);
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  const stopPointer = pixelPointer(canvas, (dx, dy) => { viewport.pan(dx / scale, dy / scale); dirty = true; }, markers.pick, factor => { keep(); viewport.zoom(factor); });
  const stopFrames = runFrames(time => {
    if (!dirty && (reduced || time - last < tick)) return;
    dirty = false;
    last = time;
    draw(time);
  });
  return {
    snapshot: () => canvas,
    looking: viewport.looking,
    focus(place) { if (canvas.dataset.drawn === 'yes') keep(); viewport.focus(place); active = place.id; dirty = true; },
    refresh() { dirty = true; },
    route(points) { route = points; dirty = true; },
    zoom(factor) { keep(); viewport.zoom(factor); },
    reset() { keep(); viewport.reset(); },
    detailView() { keep(); viewport.detailView(); },
    light(time) {
      const dark = isDark(time);
      if (dusk !== dark) keep();
      dusk = dark;
      dirty = true;
    },
    destroy() {
      stopFrames();
      stopPointer();
      observer.disconnect();
      tiles.stop();
      canvas.remove();
      names.remove();
    },
  };
}
