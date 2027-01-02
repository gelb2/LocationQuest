// 정본: [2D 지도와 핀](../../../design/GRAPHICS-RENDERING-CANON.md#2d-지도와-핀)
import { say } from '../shared/copy/index.js';
import { isDark } from '../mapped/day-time.js';
import { runFrames } from '../mapped/frame-loop.js';
import { placeRoutes } from '../mapped/moving-routes.js';
import { loadPlaces, regionPins } from '../mapped/region-pins.js';
import { seasonUniform } from '../world-real/season.js';
import { groundSampler } from '../mapped/spatial.js';
import { dayTimeOf } from '../sun-path.js';
import { openingPlaces, pixelCamera } from './camera.js';
import { openCity } from './city-ground.js';
import { drawLife } from './life.js';
import { drawMoving } from './moving.js';
import { pixelMarkers } from './markers.js';
import { overview } from './overview.js';
import { pixelPointer } from './pointer.js';
import { rise } from './projection.js';
import { drawRoute } from './route.js';
import { pixelSigns } from './signs.js';
import { pixelTiles, tileSize } from './tiles.js';
import { boxOf } from '../../../game-mode/src/landscape.js';

const tick = 83;

/** Screen pixels for one pixel of the picture. Always a whole number, so every pixel is the same square. */
const unitFor = (width, ratio) => Math.max(ratio >= 2.6 ? 4 : ratio >= 1.5 ? 3 : 2, Math.ceil(width * ratio / 760));

/** 이은 도시들. 주소는 작업 스레드도 읽을 수 있게 온전히 적는다. */
const around = neighbours => neighbours.map(({ id, path }) => ({ id, base: new URL(import.meta.env.BASE_URL + path, document.baseURI).href }));

/** `index` 는 3D 지도와 같은 조각 목록, `opened` 는 원점으로 놓는 구역이다. 없으면 구역 하나를 그린다. 조각을 그리는 지도는 `wide` 이고, 자유모드의 3D 지도와 같은 명령을 받는다.
 * `neighbours` 는 이어 그릴 다른 도시, `at` 은 처음 볼 자리, `visit(핀)` 은 다른 구역의 핀을 누른 일이다. */
export async function makePixelScene(stage, data, select, { city, region, index, opened, neighbours = [], at, visit, pixelAds }) {
  const canvas = document.createElement('canvas'), names = document.createElement('div'), ctx = canvas.getContext('2d', { alpha: false });
  canvas.className = 'real-pixel';
  canvas.dataset.sayLabel = '2D 지형';
  canvas.setAttribute('aria-label', say('2D 지형'));
  if (!ctx) throw new Error('2D 지도를 열 수 없습니다.');
  names.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none';
  // The cities on the land tiles of the 3D map, in metres above the sea. A region counts its heights from its own river.
  const land = index && await openCity(city, data, { index, opened, others: around(neighbours) });
  if (index && !land) throw new Error('2D 지도를 열 수 없습니다.');
  const heightOf = land ? place => land.known(...place.point) ?? (Number.isFinite(place.baseY) && !place.from ? place.baseY + land.datum : land.ground(...place.point)) : place => place.baseY;
  const priority = openingPlaces(city, region, data.places.landmarks).map(place => ({ ...place, baseY: heightOf(place) }));
  const mark = () => { dirty = true; }, ground = land?.ground ?? groundSampler(data.elevation), viewport = pixelCamera(canvas, land?.bounds ?? data.manifest.bounds, ground, land?.shown ?? data.manifest.focus, priority, land?.known), tiles = pixelTiles(data, mark, land), preview = land && overview(land, mark);
  const homes = [city, ...neighbours], pins = land && regionPins({ changed: mark, load: (id, name) => loadPlaces(land.cities.find(item => item.id === id).base, name) });
  const signs = land && pixelSigns(stage, { ground, stands: (x, z) => land.known(x, z) !== undefined }, mark);
  const markers = pixelMarkers(canvas, names, data.places.landmarks, select, heightOf, { visit, touring: () => Boolean(stage.closest?.('[data-tour]')) }), reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let route, active = null, from, dusk = false, dirty = true, last = -tick, scale = 1;
  // 움직이는 분수, 전동차, 유람선의 길은 서울의 조각 지도에만 있다. 이웃 도시를 이으면 조각 틀이 바뀌어 다시 놓는다.
  let moving, movingFrame;
  const movingRoutes = () => {
    if (movingFrame !== land.frame) {
      movingFrame = land.frame;
      moving = 'namsan' in (land.index.regions ?? {}) ? placeRoutes(land.frame) : undefined;
    }
    return moving;
  };
  if (land) land.joined = () => { tiles.join(); preview.join(); viewport.widen(land.bounds); };

  function resize() {
    const box = boxOf(stage), ratio = devicePixelRatio || 1, unit = unitFor(box.width, ratio);
    scale = unit / ratio;
    canvas.width = Math.ceil(box.width / scale) + 1;
    canvas.height = Math.ceil(box.height / scale) + 1;
    canvas.style.width = canvas.width * scale + 'px';
    canvas.style.height = canvas.height * scale + 'px';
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
      const area = { left, top, metres: camera.metres, level: camera.level };
      preview?.paint(ctx, area, dusk, tiles.streets);
      tiles.preview(ctx, area, dusk);
    }
    for (const { x, y, drawn } of ready) if (drawn) {
      ctx.drawImage(drawn.canvas, x, y);
      if (reduced) continue;
      ctx.fillStyle = dusk ? '#e8b98f' : '#dff3ea';
      const beat = Math.floor(time / 160);
      for (let index = 0; index < drawn.ripples.length; index += 5) if ((index * 7 + beat) % 30 < 4) ctx.fillRect(x + drawn.ripples[index] % tileSize, y + Math.floor(drawn.ripples[index] / tileSize), 2, 1);
    }
    const grid = new Map(ready.map(tile => [tile.col * 65536 + tile.row, tile.drawn]));
    const coverAt = (x, y) => {
      const px = x + left, py = y + top, col = Math.floor(px / tileSize), row = Math.floor(py / tileSize);
      return grid.get(col * 65536 + row)?.cover[(py - row * tileSize) * tileSize + px - col * tileSize];
    };
    if (!reduced) {
      for (const routes of tiles.routes()) drawLife(ctx, view, routes, time / 1000, dusk, (x, y) => coverAt(x, y) !== 0);
      // 전동차(`over`)는 제가 달리는 상판(2)에는 가리지 않는다.
      if (land && movingRoutes()) drawMoving(ctx, view, moving, time / 1000, dusk, (x, y, over) => { const at = coverAt(x, y); return at !== 0 && !(over && at === 2); }, seasonUniform.value === 3);
    }
    ads?.draw(ctx, view, time, reduced);
    drawRoute(ctx, view, route, ground, reduced ? 0 : time);
    if (land) {
      const down = camera.level * rise, { metres } = camera;
      pins.look(land, homes.filter(({ id }) => land.cities.some(item => item.id === id)), [camera.left * metres, camera.top * metres + down, (camera.left + canvas.width) * metres, (camera.top + canvas.height) * metres + down]);
      markers.beside(pins.pins);
      signs.draw(camera, scale);
    }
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
    preview?.stop();
    land?.stop();
    signs?.dispose();
    throw error;
  }
  const ads = land && pixelAds(land, mark, import.meta.env.BASE_URL);
  stage.append(canvas, names);
  resize();
  if (land && at) viewport.moveTo(at);
  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  /** 누른 자리의 핀을 고른다. 핀이 없으면 그 자리의 행사 마크를 누른다. 3D 지도와 같은 차례다. */
  const press = (x, y) => { if (!markers.pick(x, y)) signs?.press(x, y); };
  const stopPointer = pixelPointer(canvas, (dx, dy) => { viewport.pan(dx / scale, dy / scale); dirty = true; }, press, (factor, x, y) => {
    const box = boxOf(stage);
    mark();
    viewport.zoom(factor, [(x - box.left) / scale - canvas.width / 2, (y - box.top) / scale - canvas.height / 2]);
  });
  const stopFrames = runFrames(time => {
    if (!dirty && (reduced || time - last < tick)) return;
    dirty = false;
    last = time;
    draw(time);
  });
  /** 하루의 때나 시간 막대의 시각으로 낮 그림과 어두운 그림을 고른다. */
  function light(time) {
    const dark = isDark(typeof time === 'object' ? dayTimeOf(time) : time);
    if (dusk === dark) return;
    mark();
    dusk = dark;
  }
  /** 조각을 그리는 지도가 더 받는 명령. 이름과 뜻은 3D 지도(world-real/map/view.js)와 같다. */
  const roaming = land && {
    wide: true, signs, onJump: viewport.onJump,
    height: ground,
    /** 다른 구역이나 코스의 장소로 바꾸고 그 자리로 옮긴다. */
    moveTo(next, spot, picked) { mark(); markers.set(next); active = null; from = undefined; route = undefined; viewport.moveTo(spot, picked); },
    view: () => viewport.state,
    restore(state) { mark(); viewport.restore({ zoom: viewport.state.zoom, ...state }); },
    cityAt: land.cityAt,
    selectedPin: () => from,
  };
  return {
    ...roaming,
    snapshot: () => canvas,
    looking: viewport.looking,
    focus(place) { viewport.focus(place); active = place.id; from = place.from; dirty = true; },
    refresh() { dirty = true; },
    route(points) { route = points; dirty = true; },
    zoom(factor) { mark(); viewport.zoom(factor); },
    reset() { mark(); viewport.reset(); },
    detailView() { mark(); viewport.detailView(); },
    light,
    /** 시간 막대가 흐른다. */
    flow: light,
    destroy() {
      ads?.stop();
      land?.stop();
      pins?.stop();
      signs?.dispose();
      stopFrames();
      stopPointer();
      observer.disconnect();
      tiles.stop();
      preview?.stop();
      canvas.width = canvas.height = 0;
      canvas.remove();
      names.remove();
    },
  };
}
