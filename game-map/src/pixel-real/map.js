import { runFrames } from '../mapped/frame-loop.js';
import { pixelCamera } from './camera.js';
import { pixelLayers } from './layers.js';
import { pixelMarkers } from './markers.js';
import { pixelPointer } from './pointer.js';
import { loadPixelSurfaces } from './surfaces.js';

export async function makePixelScene(stage, data, select, signal) {
  const materials = await loadPixelSurfaces();
  signal?.throwIfAborted();
  const canvas = document.createElement('canvas');
  canvas.className = 'real-pixel';
  canvas.setAttribute('aria-label', '경안천 2D 지형');
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('2D 지도를 열 수 없습니다.');

  const viewport = pixelCamera(canvas, data.manifest.bounds);
  const layers = pixelLayers(data, materials);
  const markers = pixelMarkers(canvas, data.places.landmarks, select);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let route, active = null, dusk = false, dirty = true, last = 0, camera;
  function resize() {
    const box = stage.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(.5, 650 / Math.max(box.width, 1)));
    canvas.width = Math.max(2, Math.round(box.width * ratio));
    canvas.height = Math.max(2, Math.round(box.height * ratio));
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
    dirty = true;
  }, markers.pick);
  const stopFrames = runFrames(time => {
    if (!dirty && (reduced || time - last < 64)) return;
    if (dirty) {
      camera = viewport.snapshot();
      layers.rebuild(camera, dusk);
      dirty = false;
    }
    layers.draw(ctx, camera, time, dusk, reduced);
    drawRoute(ctx, camera, route);
    markers.draw(ctx, camera, active);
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

function drawRoute(ctx, camera, points) {
  if (!(points?.length > 1)) return;
  ctx.save();
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.beginPath();
  points.forEach(([x, z], index) => ctx[index ? 'lineTo' : 'moveTo'](...camera.project(x, z, 8)));
  for (const [width, color] of [[6, '#172c31'], [3.4, '#fac84d']]) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  ctx.restore();
}
