import { runFrames } from '../mapped/frame-loop.js';
import { groundSampler } from '../mapped/spatial.js';
import { pixelCamera } from './camera.js';
import { overscan, pixelLayers } from './layers.js';
import { pixelMarkers } from './markers.js';
import { pixelPointer } from './pointer.js';
import { loadPixelSurfaces } from './surfaces.js';

export async function makePixelScene(stage, data, select, signal) {
  const materials = await loadPixelSurfaces();
  signal?.throwIfAborted();
  const canvas = document.createElement('canvas');
  canvas.className = 'real-pixel';
  canvas.setAttribute('aria-label', '2D 지형');
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('2D 지도를 열 수 없습니다.');

  const viewport = pixelCamera(canvas, data.manifest.bounds, groundSampler(data.elevation));
  const layers = pixelLayers(data, materials);
  const markers = pixelMarkers(canvas, data.places.landmarks, select);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let route, active = null, dusk = false, dirty = true, last = 0, moved = 0, camera, drawn, size = 1;
  function resize() {
    const box = stage.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(.5, 1300 / Math.max(box.width, 1)));
    canvas.width = Math.max(2, Math.round(box.width * ratio));
    canvas.height = Math.max(2, Math.round(box.height * ratio));
    // Pins and the walking line keep their size on a wide screen.
    size = box.width * ratio > 660 ? 1.7 : 1.2;
    layers.resize(canvas.width, canvas.height);
    dirty = true;
  }

  stage.append(canvas);
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  const stopPointer = pixelPointer(canvas, (dx, dy) => {
    if (!camera) return;
    viewport.pan(dx, dy);
    moved = performance.now();
  }, markers.pick);
  const stopFrames = runFrames(time => {
    const shift = drawn && slid(drawn, viewport.snapshot()), still = !shift?.some(Boolean);
    if (!dirty && still && (reduced || time - last < 64)) return;
    camera = viewport.snapshot();
    if (!still && (Math.max(...shift.map(Math.abs)) > overscan || performance.now() - moved > 160)) dirty = true;
    if (dirty) {
      layers.rebuild(camera, dusk);
      drawn = camera;
      dirty = false;
    }
    layers.draw(ctx, camera, time, dusk, reduced, slid(drawn, camera));
    drawRoute(ctx, camera, route, size);
    markers.draw(ctx, camera, active, size);
    last = time;
  });
  return {
    focus(place) { viewport.focus(place); active = place.id; dirty = true; },
    refresh() { dirty = true; },
    route(points) { route = points; dirty = true; },
    zoom(factor) { viewport.zoom(factor); dirty = true; },
    reset() { viewport.reset(); dirty = true; },
    detailView() { viewport.detailView(); dirty = true; },
    light(value) { dusk = value; dirty = true; },
    destroy() {
      stopFrames();
      stopPointer();
      observer.disconnect();
      canvas.remove();
    },
  };
}

/** Whole pixels the picture has moved since it was drawn. */
function slid(drawn, camera) {
  const [a, b] = [drawn, camera].map(view => view.project(0, 0, 0));
  return [Math.round(b[0] - a[0]), Math.round(b[1] - a[1])];
}

function drawRoute(ctx, camera, points, size) {
  if (!(points?.length > 1)) return;
  ctx.save();
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.beginPath();
  points.forEach(([x, z], index) => ctx[index ? 'lineTo' : 'moveTo'](...camera.project(x, z, 8)));
  for (const [width, color] of [[6, '#172c31'], [3.4, '#fac84d']]) {
    ctx.lineWidth = width * size;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  ctx.restore();
}
