// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
import { mapDongLabels } from './navigation-map-labels.js';
import { visitOrder } from './navigation-stops.js';
import { editStops, finalColor, routeDistance, withFinal } from './argos-plans.js';
import { fitMap, mapItinerary } from './navigation-map-places.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { tankMark } from './tank-mark.js';
import { placeName, relabel, say, stopCount } from './copy/index.js';
import { boxOf } from '../../../game-mode/src/landscape.js';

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

export function smallMap(field, frame, contacts, final) {
  const button = document.createElement('button'), canvas = document.createElement('canvas');
  button.type = 'button'; button.dataset.sayLabel = '큰 지도'; button.setAttribute('aria-label', say('큰 지도'));
  document.getElementById('battle-map').append(button); button.append(canvas);
  canvas.width = canvas.height = miniSize;
  const ctx = canvas.getContext('2d'), cached = new WeakMap(), scale = miniSize / (2 * span), p = tankRoot.position;
  let drawn = -Infinity, idle = 0, drawnPaths;
  const waiting = new Map();
  let closed = false;
  const schedule = fn => window.requestIdleCallback ? window.requestIdleCallback(fn, { timeout: 500 }) : setTimeout(fn, 30);
  const cancel = token => window.cancelIdleCallback ? window.cancelIdleCallback(token) : clearTimeout(token);
  function bake(deadline) {
    idle = 0;
    const until = performance.now() + Math.min(2, deadline?.timeRemaining() ?? 2);
    for (const [tile, steps] of waiting) {
      if (field.tiles.get(tile.id) !== tile) waiting.delete(tile);
      else do {
        if (steps.next().done) { waiting.delete(tile); break; }
      } while (performance.now() < until);
      if (performance.now() >= until) break;
    }
    if (waiting.size) idle = schedule(bake);
  }
  field.mapOpened = tile => {
    if (cached.has(tile) || waiting.has(tile)) return;
    waiting.set(tile, background(tile));
    if (!idle) idle = schedule(bake);
  };
  field.prepareMiniMap = async (tile, prepare) => {
    const steps = waiting.get(tile);
    if (!steps) return;
    waiting.delete(tile);
    while (!closed && field.tiles.get(tile.id) === tile) {
      if (await prepare(() => closed || steps.next().done)) break;
    }
  };
  for (const tile of field.tiles.values()) field.mapOpened(tile);
  // 조각 하나에 건물이 수천 개다. 같은 경로에 나눠 그리되 면은 마지막에 한 번만 채운다.
  function* background(tile) {
    const image = document.createElement('canvas'), size = Math.ceil(frame.size * scale);
    image.width = image.height = size;
    const g = image.getContext('2d');
    g.fillStyle = ground; g.fillRect(0, 0, size, size);
    g.setTransform(size / frame.size, 0, 0, size / frame.size, size / 2, size / 2);
    let count = 0;
    function* fill(shapes, color) {
      g.fillStyle = color; g.beginPath();
      for (const { ring, holes } of shapes) for (const line of [ring, ...(holes ?? [])]) {
        track(g, line, 0, 0, 0, 1);
        g.closePath();
        if (++count % 64 === 0) yield;
      }
      g.fill();
      yield;
    }
    yield* fill(tile.data.surface.water, river);
    yield* fill(tile.data.structures.buildings, blocks);
    g.strokeStyle = roads; g.lineCap = 'round';
    for (const road of tile.data.mobility.roads) {
      g.lineWidth = road.widthM >= 9 ? 2.8 : 1.2;
      g.beginPath();
      for (const line of road.centerlines ?? []) track(g, line, 0, 0, 0, 1);
      g.stroke();
      if (++count % 32 === 0) yield;
    }
    yield* fill(tile.data.mobility.bridges, roads);
    blendTile(g, size, 35 / frame.size);
    cached.set(tile, image);
  }
  function draw(now) {
    const nav = field.navigation;
    if (now - drawn < 100 && drawnPaths === nav.paths) return;
    drawnPaths = nav.paths;
    drawn = now;
    ctx.fillStyle = ground; ctx.fillRect(0, 0, miniSize, miniSize);
    const x = p.x - span, z = p.z - span;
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
    if (final) {
      const dx = (final.at[0] - p.x) * scale, dz = (final.at[1] - p.z) * scale, middle = miniSize / 2;
      const clamp = Math.min(1, (middle - 14) / Math.max(1, Math.abs(dx), Math.abs(dz)));
      const a = middle + dx * clamp, b = middle + dz * clamp;
      ctx.fillStyle = finalColor; ctx.strokeStyle = ground; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(a, b - 9); ctx.lineTo(a + 9, b); ctx.lineTo(a, b + 9); ctx.lineTo(a - 9, b); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.font = '750 20px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const labelX = Math.max(40, Math.min(miniSize - 40, a)), labelY = b < 38 ? b + 20 : b - 20;
      const goal = placeName(final.name);
      ctx.strokeText(goal, labelX, labelY); ctx.fillText(goal, labelX, labelY);
    }
    contacts.map(ctx, x, z, scale, miniSize, miniSize, 8, now);
    ctx.save(); ctx.translate(miniSize / 2, miniSize / 2); ctx.rotate(Math.PI - tankRoot.rotation.y);
    ctx.fillStyle = '#f9f3e6'; ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(8, 8); ctx.lineTo(-8, 8); ctx.fill(); ctx.restore();
  }
  return { button, draw, dispose() {
    if (idle) cancel(idle);
    closed = true; waiting.clear(); field.mapOpened = field.prepareMiniMap = undefined; button.remove();
  } };
}

export function largeMap(nav, button, name, contains, { set, remaining, chosen: activePlan }, contacts, places, presets, argos, visited) {
  const dialog = document.createElement('dialog');
  dialog.id = 'battle-navigation'; dialog.dataset.sayLabel = '목적지'; dialog.dataset.tongue = ''; dialog.setAttribute('aria-label', say('목적지'));
  dialog.innerHTML = '<div><canvas data-say-label="도시 지도"></canvas><footer><output></output><button type="button" data-say="지우기"></button><button type="button" data-say="출발" autofocus></button></footer></div>';
  relabel(dialog);
  document.getElementById('battle-hud').append(dialog);
  const canvas = dialog.querySelector('canvas'), ctx = canvas.getContext('2d');
  const backdrop = new OffscreenCanvas(1, 1), under = backdrop.getContext('2d');
  const [clear, go] = dialog.querySelectorAll('button'), distance = dialog.querySelector('output');
  const planButtons = [];
  let chosen, planRequest = 0;
  if (argos) {
    const panel = document.createElement('div');
    panel.className = 'battle-route-plans'; panel.setAttribute('role', 'group'); panel.dataset.sayLabel = '경로'; panel.setAttribute('aria-label', say('경로'));
    distance.before(panel);
    for (const plan of argos.plans) {
      const select = document.createElement('button'), title = document.createElement('span'), stats = document.createElement('small');
      select.type = 'button'; title.dataset.say = plan.label; title.textContent = say(plan.label); stats.textContent = stopCount(plan.stops.length);
      select.append(title, stats); panel.append(select); planButtons.push({ plan, select, stats });
      select.addEventListener('click', () => {
        stops = remaining(plan.stops, plan.id); chosen = plan.id; editing = true;
        if (raster) centre(); redraw();
      });
    }
  }
  const pointers = new Map(), p = tankRoot.position, dongs = mapDongLabels(ctx, places, presets, visited), mark = tankMark();
  let raster = nav.map, roads, here, total, hover = false, pointerX = 0, pointerY = 0;
  let backgroundX, backgroundZ, backgroundScale;
  let stops = [], previewStops = [], paths = [], scale = 1, fit = 1, x = 0, z = 0, width = 1, height = 1, ratio = 1, moved, editing, request = 0, drawn = -Infinity;
  const order = () => argos ? stops : visitOrder(stops);
  const live = () => argos && !editing;
  let dragged = -1, dragPointer, hold, removed = false;
  function measurePlans() {
    const wanted = ++planRequest;
    for (const { plan, stats } of planButtons) {
      const pending = remaining(plan.stops, plan.id);
      stats.textContent = stopCount(pending.length);
      nav.preview(pending, (_, length) => {
        if (wanted !== planRequest || !dialog.open) return;
        stats.textContent = (Number.isFinite(length) ? routeDistance(length) + ' · ' : '') + stopCount(pending.length);
      });
    }
  }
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
    [fit, scale, a, b] = fitMap(raster.bounds, nav.grid, width, height, p, argos?.final.at ?? stops[0]?.at, argos ? presets.concat(stops) : []);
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
    const lines = live() ? nav.paths : paths;
    for (let i = 0; i < lines.length; i++) track(ctx, lines[i], !i && live() ? nav.cursor : 0, x, z, scale, true);
    ctx.stroke();
    contacts.map(ctx, x, z, scale, width, height, 5, now);
    dongs.markers();
    ctx.font = '700 11px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    stops.forEach((stop, i) => {
      const { at, name: fallback, id, final } = stop;
      const dragging = dragged === i && moved, a = dragging ? pointerX : (at[0] - x) * scale, b = dragging ? pointerY : (at[1] - z) * scale;
      ctx.fillStyle = visited ? (visited(id) ? '#a0aaa3' : route) : final ? finalColor : route;
      ctx.beginPath();
      if (id) ctx.arc(a, b - 17, 8, 0, Math.PI * 2);
      else {
        ctx.moveTo(a, b); ctx.lineTo(a - 8, b - 12); ctx.quadraticCurveTo(a - 12, b - 27, a, b - 27);
        ctx.quadraticCurveTo(a + 12, b - 27, a + 8, b - 12);
      }
      ctx.fill();
      if (final && visited) {
        ctx.strokeStyle = finalColor; ctx.lineWidth = 2.5;
        ctx.stroke();
      }
      if (i || argos) {
        ctx.font = '700 11px system-ui'; ctx.fillStyle = ground; ctx.fillText(argos ? i + 1 : i, a, b - (id ? 17 : 18));
      }
      const label = placeName(id ? fallback : name(...at) || fallback);
      if (label && a >= 0 && a <= width && b >= 0 && b <= height) dongs.pin(label, a, b < 48 ? b + 12 : b - 35, width, final, id);
    });
    dongs.tank();
    if (hover) {
      const label = placeName(name(x + pointerX / scale, z + pointerY / scale));
      if (label) {
        ctx.font = '750 13px system-ui';
        const half = ctx.measureText(label).width / 2;
        const a = pointerX + 10 + half <= width - half ? pointerX + 10 + half : pointerX - 10 - half;
        dongs.point(label, Math.max(half + 4, Math.min(width - half - 4, a)), pointerY < 26 ? pointerY + 18 : pointerY - 12);
      }
    }
    // 목적지 표식과 글씨보다 위에 둔다.
    mark.draw(ctx, tankX, tankY, tankRoot.rotation.y);
  }
  function showRoute() {
    const length = live() ? nav.paths.length ? nav.remaining + nav.followingMetres : undefined : total;
    const pins = argos && !live() ? previewStops : stops;
    const text = pins.length ? mapItinerary(here, pins, name, length, Boolean(argos)) : placeName(here ?? '');
    if (distance.textContent !== text) distance.textContent = text;
  }
  function redraw() {
    const wanted = ++request;
    paths = [];
    previewStops = argos && !live() ? remaining(order(), chosen) : order();
    if (argos) dongs.selected(stops);
    for (const { plan, select } of planButtons) select.setAttribute('aria-pressed', String(chosen === plan.id));
    go.disabled = !stops.length;
    clear.disabled = stops.length <= (argos ? 1 : 0);
    total = undefined; showRoute();
    paint();
    if (!stops.length || live()) return;
    nav.preview(previewStops, (lines, length) => {
      if (wanted !== request || !dialog.open) return;
      paths = lines; total = length;
      showRoute(); paint();
    });
  }
  const zoom = (factor, a, b) => {
    const next = Math.min(fit * 30, Math.max(fit * .8, scale * factor));
    x += a * (1 / scale - 1 / next); z += b * (1 / scale - 1 / next); scale = next;
  };
  nav.onMap = map => { raster = map; backgroundScale = undefined; if (dialog.open) centre(); };
  button.addEventListener('click', () => {
    if (dialog.open) return;
    stops = argos ? nav.stops : nav.stops.length ? [nav.stops.at(-1), ...nav.stops.slice(0, -1)] : [];
    chosen = activePlan();
    editing = false; hover = false; dialog.showModal(); redraw(); nav.showMap(); measurePlans();
  });
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => { pointers.clear(); clearTimeout(hold); dragged = -1; hover = false; });
  clear.addEventListener('click', () => {
    chosen = undefined; stops = argos ? [argos.final] : []; editing = true;
    if (!argos) set(stops);
    redraw();
  });
  go.addEventListener('click', () => {
    if (!argos || editing) {
      const preset = argos?.plans.find(plan => plan.id === chosen);
      set(preset ? preset.stops : order(), chosen);
    }
    dialog.close();
  });
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    zoom(Math.exp(-event.deltaY * .002), event.offsetX, event.offsetY); paint();
  }, { passive: false });
  function locate(event) {
    const box = boxOf(canvas);
    pointerX = event.clientX - box.left; pointerY = event.clientY - box.top;
    hover = pointerX >= 0 && pointerX <= width && pointerY >= 0 && pointerY <= height;
  }
  canvas.addEventListener('pointerleave', () => { hover = false; });
  function pinAt(a, b, skip = -1) {
    let best = -1, nearest = 22;
    for (let i = 0; i < stops.length; i++) {
      if (i === skip) continue;
      const point = stops[i].at, dx = a - (point[0] - x) * scale, dy = b - (point[1] - z) * scale;
      const distance = Math.min(Math.hypot(dx, dy), Math.hypot(dx, dy + 17));
      if (distance < nearest) { best = i; nearest = distance; }
    }
    return best;
  }
  canvas.addEventListener('contextmenu', event => { if (argos) event.preventDefault(); });
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !raster || pointers.size >= 2) return;
    locate(event); canvas.setPointerCapture(event.pointerId);
    moved = pointers.size > 0; removed = false;
    clearTimeout(hold); dragged = argos && !moved ? pinAt(pointerX, pointerY) : -1;
    if (dragged >= 0 && !stops[dragged].final) {
      dragPointer = event.pointerId;
      hold = setTimeout(() => {
        stops = editStops(stops, dragged, -1);
        dragged = -1; removed = true; chosen = undefined; editing = true; redraw();
      }, 550);
    }
    pointers.set(event.pointerId, [event.clientX, event.clientY, event.clientX, event.clientY]);
  });
  canvas.addEventListener('pointermove', event => {
    locate(event);
    const current = pointers.get(event.pointerId);
    if (!current) return;
    const [a, b, firstX, firstY] = current, dx = event.clientX - a, dy = event.clientY - b;
    if (Math.hypot(event.clientX - firstX, event.clientY - firstY) > 5) moved = true;
    if (!moved || removed) return;
    hover = false; clearTimeout(hold);
    if (dragged >= 0 && argos) { if (!stops[dragged].final) paint(); return; }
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
    if (!pointers.delete(event.pointerId)) return;
    clearTimeout(hold);
    if (pointers.size) return;
    const from = dragged; dragged = -1;
    if (removed || event.type !== 'pointerup') { paint(); return; }
    locate(event);
    if (!hover) { paint(); return; }
    const at = [x + pointerX / scale, z + pointerY / scale];
    if (argos && from >= 0 && moved && dragPointer === event.pointerId && !stops[from].final) {
      const target = pinAt(pointerX, pointerY, from), move = !stops[from].id && contains(...at) ? at : undefined;
      if (target >= 0 || move) { stops = editStops(stops, from, target, move); chosen = undefined; editing = true; }
      redraw(); return;
    }
    if (moved || argos && from >= 0) return;
    let preset, radius = 13;
    for (const stop of presets) {
      const reach = Math.hypot(at[0] - stop.at[0], at[1] - stop.at[1]) * scale;
      if (reach < radius) { radius = reach; preset = stop; }
    }
    if (!preset && !contains(...at)) return;
    if (!editing) { if (!argos) stops = []; editing = true; }
    const stop = preset ?? { at, name: name(...at) };
    if (argos) { stops = withFinal([...stops, stop], argos.final); chosen = undefined; }
    else stops.push(stop);
    redraw();
  }
  canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
  return {
    dongs(value) { dongs.dongs(value); if (dialog.open) showRoute(); },
    current(id, label) { here = label; dongs.current(id, label); if (dialog.open) showRoute(); },
    roads(data) { roads = data.paths; backgroundScale = undefined; dongs.bridges(data.bridges); },
    draw(now) {
      if (!dialog.open) return;
      if (live() && stops !== nav.stops) {
        stops = nav.stops; chosen = activePlan(); redraw();
      } else if (now - drawn >= 100) { if (live()) showRoute(); paint(now); }
    },
    close() { if (dialog.open) dialog.close(); },
    dispose() { clearTimeout(hold); measure.disconnect(); dialog.remove(); },
  };
}
