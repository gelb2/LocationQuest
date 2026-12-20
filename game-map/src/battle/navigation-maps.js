import { mapDongLabels } from './navigation-map-labels.js';
import { visitOrder } from './navigation-stops.js';
import { fitMap, mapItinerary } from './navigation-map-places.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';

const route = '#ffa24a', ground = '#171f1e', roads = '#75827a', river = '#304e56', blocks = '#343e39';
const span = 600, miniSize = 336;
const track = (ctx, points, start, x, z, scale, linked = false) => {
  if (start >= points.length) return;
  if (linked) ctx.lineTo((points[start][0] - x) * scale, (points[start][1] - z) * scale);
  else ctx.moveTo((points[start][0] - x) * scale, (points[start][1] - z) * scale);
  for (let i = start + 1; i < points.length; i++) ctx.lineTo((points[i][0] - x) * scale, (points[i][1] - z) * scale);
};

function cityBackground(ctx, raster, grid, x, z, scale, large = false) {
  if (!raster) return;
  const [left, top, right, bottom] = raster.bounds;
  ctx.drawImage(large ? raster.large : raster.image, (left + grid[0] - x) * scale, (top + grid[1] - z) * scale, (right - left) * scale, (bottom - top) * scale);
}

function blendTile(ctx, size, border) {
  ctx.resetTransform();
  ctx.globalCompositeOperation = 'destination-in';
  for (let axis = 0; axis < 2; axis++) {
    const fade = ctx.createLinearGradient(0, 0, axis ? 0 : size, axis ? size : 0);
    fade.addColorStop(0, 'transparent'); fade.addColorStop(border, 'black');
    fade.addColorStop(1 - border, 'black'); fade.addColorStop(1, 'transparent');
    ctx.fillStyle = fade; ctx.fillRect(0, 0, size, size);
  }
}

export function smallMap(field, frame, contacts) {
  const button = document.createElement('button'), canvas = document.createElement('canvas');
  button.type = 'button'; button.setAttribute('aria-label', '큰 지도');
  document.getElementById('battle-map').append(button); button.append(canvas);
  canvas.width = canvas.height = miniSize;
  const ctx = canvas.getContext('2d'), cached = new WeakMap(), scale = miniSize / (2 * span), p = tankRoot.position;
  let drawn = -Infinity, idle = 0;
  const waiting = new Set();
  const schedule = fn => window.requestIdleCallback ? window.requestIdleCallback(fn, { timeout: 500 }) : setTimeout(fn, 30);
  const cancel = token => window.cancelIdleCallback ? window.cancelIdleCallback(token) : clearTimeout(token);
  function bake(deadline) {
    idle = 0;
    let first = true;
    for (const tile of waiting) {
      if (!first && !(deadline?.timeRemaining() > 2)) break;
      first = false;
      waiting.delete(tile);
      if (field.tiles.get(tile.id) === tile) background(tile);
    }
    if (waiting.size) idle = schedule(bake);
  }
  field.mapOpened = tile => {
    waiting.add(tile);
    if (!idle) idle = schedule(bake);
  };
  for (const tile of field.tiles.values()) field.mapOpened(tile);
  function background(tile) {
    if (cached.has(tile)) return cached.get(tile);
    const image = document.createElement('canvas'), size = Math.ceil(frame.size * scale);
    image.width = image.height = size;
    const g = image.getContext('2d');
    g.fillStyle = ground; g.fillRect(0, 0, size, size);
    g.setTransform(size / frame.size, 0, 0, size / frame.size, size / 2, size / 2);
    const fill = (shapes, color) => {
      g.fillStyle = color; g.beginPath();
      for (const { ring, holes } of shapes) for (const line of [ring, ...(holes ?? [])]) { track(g, line, 0, 0, 0, 1); g.closePath(); }
      g.fill();
    };
    fill(tile.data.surface.water, river);
    fill(tile.data.structures.buildings, blocks);
    g.strokeStyle = roads; g.lineCap = 'round';
    for (const road of tile.data.mobility.roads) {
      g.lineWidth = road.widthM >= 9 ? 2.8 : 1.2;
      g.beginPath();
      for (const line of road.centerlines ?? []) track(g, line, 0, 0, 0, 1);
      g.stroke();
    }
    fill(tile.data.mobility.bridges, roads);
    blendTile(g, size, 35 / frame.size);
    cached.set(tile, image);
    return image;
  }
  function draw(now) {
    if (now - drawn < 100) return;
    drawn = now;
    ctx.fillStyle = ground; ctx.fillRect(0, 0, miniSize, miniSize);
    const x = p.x - span, z = p.z - span, nav = field.navigation;
    cityBackground(ctx, nav.map, nav.grid, x, z, scale);
    for (const tile of field.tiles.values()) {
      const [a, b] = tile.offset, west = a - frame.half, north = b - frame.half;
      if (Math.abs(p.x - a) > span + frame.half || Math.abs(p.z - b) > span + frame.half) continue;
      const image = cached.get(tile);
      if (image) ctx.drawImage(image, (west - x) * scale, (north - z) * scale, frame.size * scale, frame.size * scale);
    }
    ctx.strokeStyle = route; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.beginPath();
    ctx.moveTo(miniSize / 2, miniSize / 2);
    if (nav.paths.length) track(ctx, nav.paths[0], nav.cursor, x, z, scale, true);
    for (let i = 1; i < nav.paths.length; i++) track(ctx, nav.paths[i], 0, x, z, scale);
    ctx.stroke();
    contacts.map(ctx, x, z, scale, miniSize, miniSize, 8, now);
    ctx.save(); ctx.translate(miniSize / 2, miniSize / 2); ctx.rotate(Math.PI - tankRoot.rotation.y);
    ctx.fillStyle = '#f9f3e6'; ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(8, 8); ctx.lineTo(-8, 8); ctx.fill(); ctx.restore();
  }
  return { button, draw, dispose() {
    if (idle) cancel(idle);
    waiting.clear(); field.mapOpened = undefined; button.remove();
  } };
}

export function largeMap(nav, button, name, contains, set, contacts, places, presets) {
  const dialog = document.createElement('dialog');
  dialog.id = 'battle-navigation'; dialog.setAttribute('aria-label', '목적지');
  dialog.innerHTML = '<div><canvas aria-label="도시 지도"></canvas><footer><output></output><button type="button">지우기</button><button type="button" autofocus>출발</button></footer></div>';
  document.getElementById('battle-hud').append(dialog);
  const canvas = dialog.querySelector('canvas'), ctx = canvas.getContext('2d');
  const backdrop = new OffscreenCanvas(1, 1), under = backdrop.getContext('2d');
  const [clear, go] = dialog.querySelectorAll('button'), distance = dialog.querySelector('output');
  const pointers = new Map(), p = tankRoot.position, dongs = mapDongLabels(ctx, places, presets);
  let raster = nav.map, roads, here, total, hover = false, pointerX = 0, pointerY = 0;
  let backgroundX, backgroundZ, backgroundScale;
  let stops = [], paths = [], scale = 1, fit = 1, x = 0, z = 0, width = 1, height = 1, ratio = 1, moved, editing, request = 0, drawn = -Infinity;
  const order = () => visitOrder(stops);
  const measure = new ResizeObserver(() => {
    if (!dialog.open) return;
    width = canvas.clientWidth; height = canvas.clientHeight; ratio = Math.min(2, devicePixelRatio);
    backdrop.width = canvas.width = width * ratio; backdrop.height = canvas.height = height * ratio;
    backgroundScale = undefined;
    if (raster) centre(); else paint();
  });
  measure.observe(canvas);
  function centre() {
    let a, b;
    [fit, scale, a, b] = fitMap(raster.bounds, nav.grid, width, height, p, stops[0]?.at);
    x = a - width / (2 * scale); z = b - height / (2 * scale);
    paint();
  }
  function paint(now = performance.now()) {
    drawn = now;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const zoom = scale / fit;
    if (x !== backgroundX || z !== backgroundZ || scale !== backgroundScale) {
      backgroundX = x; backgroundZ = z; backgroundScale = scale;
      under.setTransform(ratio, 0, 0, ratio, 0, 0);
      under.fillStyle = ground; under.fillRect(0, 0, width, height);
      cityBackground(under, raster, nav.grid, x, z, scale, true);
      if (roads) {
        under.setTransform(ratio * scale, 0, 0, ratio * scale, -x * scale * ratio, -z * scale * ratio);
        under.lineWidth = Math.min(1.6, .55 + zoom * .55) / scale;
        under.strokeStyle = '#8fa3a0'; under.lineJoin = under.lineCap = 'round'; under.stroke(roads);
      }
    }
    ctx.drawImage(backdrop, 0, 0, width, height);
    const tankX = (p.x - x) * scale, tankY = (p.z - z) * scale;
    dongs.draw(x, z, scale, width, height, tankX, tankY, zoom);
    ctx.beginPath(); ctx.strokeStyle = route; ctx.lineWidth = 2.5;
    ctx.moveTo(tankX, tankY);
    for (const points of paths) track(ctx, points, 0, x, z, scale, true);
    ctx.stroke();
    contacts.map(ctx, x, z, scale, width, height, 5, now);
    dongs.markers();
    ctx.fillStyle = '#f9f3e6'; ctx.beginPath(); ctx.arc(tankX, tankY, 3, 0, Math.PI * 2); ctx.fill();
    ctx.font = '700 11px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    stops.forEach(({ at, name: fallback }, i) => {
      const a = (at[0] - x) * scale, b = (at[1] - z) * scale;
      ctx.fillStyle = route;
      ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(a - 8, b - 12); ctx.quadraticCurveTo(a - 12, b - 27, a, b - 27); ctx.quadraticCurveTo(a + 12, b - 27, a + 8, b - 12); ctx.fill();
      if (i) {
        ctx.font = '700 11px system-ui'; ctx.fillStyle = ground; ctx.fillText(i, a, b - 18);
      }
      const label = name(...at) || fallback;
      if (label && a >= 0 && a <= width && b >= 0 && b <= height) dongs.pin(label, a, b < 48 ? b + 12 : b - 35, width);
    });
    dongs.tank();
    if (hover) {
      const label = name(x + pointerX / scale, z + pointerY / scale);
      if (label) {
        ctx.font = '750 13px system-ui';
        const half = ctx.measureText(label).width / 2;
        const a = pointerX + 10 + half <= width - half ? pointerX + 10 + half : pointerX - 10 - half;
        dongs.point(label, Math.max(half + 4, Math.min(width - half - 4, a)), pointerY < 26 ? pointerY + 18 : pointerY - 12);
      }
    }
  }
  function showRoute() {
    const text = stops.length ? mapItinerary(here, stops, name, total) : here ?? '';
    if (distance.textContent !== text) distance.textContent = text;
  }
  function redraw() {
    const wanted = ++request;
    paths = [];
    go.disabled = !stops.length;
    clear.disabled = !stops.length;
    total = undefined; showRoute();
    paint();
    if (!stops.length) return;
    nav.preview(order(), lines => {
      if (wanted !== request || !dialog.open) return;
      paths = lines;
      let length = 0, previous = [p.x, p.z];
      for (const line of lines) for (const point of line) {
        length += Math.hypot(previous[0] - point[0], previous[1] - point[1]);
        previous = point;
      }
      if (lines.length === stops.length) total = length;
      showRoute();
      paint();
    });
  }
  const zoom = (factor, a, b) => {
    const next = Math.min(fit * 30, Math.max(fit * .8, scale * factor));
    x += a * (1 / scale - 1 / next); z += b * (1 / scale - 1 / next); scale = next;
  };
  nav.onMap = map => { raster = map; backgroundScale = undefined; if (dialog.open) centre(); };
  button.addEventListener('click', () => {
    stops = nav.stops.length ? [nav.stops.at(-1), ...nav.stops.slice(0, -1)] : [];
    editing = false; hover = false; dialog.showModal(); redraw(); nav.showMap();
  });
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => { pointers.clear(); hover = false; });
  clear.addEventListener('click', () => { stops = []; editing = true; set(stops); redraw(); });
  go.addEventListener('click', () => { set(order()); dialog.close(); });
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    zoom(Math.exp(-event.deltaY * .002), event.offsetX, event.offsetY); paint();
  }, { passive: false });
  function locate(event) {
    const box = canvas.getBoundingClientRect();
    pointerX = event.clientX - box.left; pointerY = event.clientY - box.top;
    hover = pointerX >= 0 && pointerX <= width && pointerY >= 0 && pointerY <= height;
  }
  canvas.addEventListener('pointerleave', () => { hover = false; });
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !raster || pointers.size >= 2) return;
    locate(event); canvas.setPointerCapture(event.pointerId);
    moved = pointers.size > 0;
    pointers.set(event.pointerId, [event.clientX, event.clientY, event.clientX, event.clientY]);
  });
  canvas.addEventListener('pointermove', event => {
    locate(event);
    const current = pointers.get(event.pointerId);
    if (!current) return;
    const [a, b, firstX, firstY] = current, dx = event.clientX - a, dy = event.clientY - b;
    if (Math.hypot(event.clientX - firstX, event.clientY - firstY) > 5) moved = true;
    if (!moved) return;
    hover = false;
    if (pointers.size === 2) {
      const other = [...pointers.values()].find(point => point !== current);
      const previous = Math.hypot(a - other[0], b - other[1]);
      const left = event.clientX - event.offsetX, top = event.clientY - event.offsetY;
      if (previous > 2) zoom(Math.hypot(event.clientX - other[0], event.clientY - other[1]) / previous, (a + other[0]) / 2 - left, (b + other[1]) / 2 - top);
    }
    x -= dx / (scale * pointers.size); z -= dy / (scale * pointers.size);
    current[0] += dx; current[1] += dy;
    paint();
  });
  function release(event) {
    if (!pointers.delete(event.pointerId) || pointers.size || moved || event.type !== 'pointerup') return;
    locate(event);
    if (!hover) return;
    const at = [x + pointerX / scale, z + pointerY / scale];
    let preset, radius = 13;
    for (const stop of presets) {
      const reach = Math.hypot(at[0] - stop.at[0], at[1] - stop.at[1]) * scale;
      if (reach < radius) { radius = reach; preset = stop; }
    }
    if (!preset && !contains(...at)) return;
    if (!editing) { stops = []; editing = true; }
    stops.push(preset ?? { at, name: name(...at) }); redraw();
  }
  canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
  return {
    dongs(value) { dongs.dongs(value); if (dialog.open) showRoute(); },
    current(id, label) { here = label; dongs.current(id, label); if (dialog.open) showRoute(); },
    roads(data) { roads = data.paths; backgroundScale = undefined; dongs.bridges(data.bridges); },
    draw(now) { if (dialog.open && now - drawn >= 100) paint(now); },
    dispose() { measure.disconnect(); raster?.image.close(); raster?.large.close(); dialog.remove(); },
  };
}
