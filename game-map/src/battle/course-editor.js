// 정본: [지도 코스 조절](../../../OPERATOR-SECURITY-CANON.md#지도-코스-조절)
// 관리 화면의 게임 코스 편집(editor=argos)에 담긴 도로 지도. 게임의 작전 지도와 같은 그림, 장소, 도로망을 쓴다. 같은 출처의 바깥 화면하고만 주고받는다.
import sites from './argos-places.json' with { type: 'json' };
import { fixed, isOwn } from '../../../src/shared/argos-course/own.mjs';
import { cityFor } from '../mapped/city.js';
import { loadTileIndex } from '../mapped/load-tiles.js';
import { centerOf } from '../mapped/mode-address.js';
import { measured } from './course-measure.js';
import { mapPlaces } from './navigation-map-places.js';
import { mapGestures } from './operation/gestures.js';
import { operationMap } from './operation/map-view.js';
import { operationFrame } from './operation.js';
import { operationStops, stopToRoad } from './operation-plan.js';
import { roadSession } from './road-session.js';
import './course-editor.css';

const isAt = value => Array.isArray(value) && value.length === 2 && value.every(Number.isFinite);
const isPlace = place => isOwn(place?.id) && isAt([place.coords?.lat, place.coords?.lng]) && Number.isFinite(place.radiusM);

/** 물음에 답하는 도로망. 거리와 길은 게임의 작전 지도가 받는 답 그대로다. */
export function courseRoads({ roads, frame }) {
  const standing = place => ({ ...place, at: frame.point(place.coords.lng, place.coords.lat), final: place.id === fixed.final });
  const known = sites.map(standing);
  /** 가장 가까운 찻길까지의 미터. 서울의 동 경계 밖이면 재지 않는다. */
  async function spot([lat, lng]) {
    const at = frame.point(lng, lat), dongs = await roads.dongs([0, 0]);
    if (!dongs) return { reason: 'lost' };
    if (!dongs.at(...at)) return { reason: 'outside' };
    const { snapped } = await roads.request({ from: at, plans: [] });
    return { roadM: Math.round(Math.hypot(snapped[0] - at[0], snapped[1] - at[1])) };
  }
  async function leaving(start, order, argos) {
    const goals = operationStops(order, start, argos), { snapped, routes: [found] } = await roads.request({ from: start.at, plans: [goals.map(stopToRoad)] });
    return { ...measured([start, ...goals], snapped, found), from: snapped, paths: found.paths };
  }
  /** 을지로3가에서 차례로 이은 구간의 미터(`legs`)와, `origin` 에서 떠날 때의 전체 거리(`metres`)와 길. */
  async function route({ origin, stops, places }) {
    const candidates = [...known, ...places.filter(isPlace).map(standing)], byId = new Map(candidates.map(place => [place.id, place]));
    const order = stops.map(id => byId.get(id)), start = byId.get(origin);
    if (!start || order.some(stop => !stop)) return { reason: 'lost' };
    const argos = { candidates, final: byId.get(fixed.final) }, first = await leaving(byId.get(fixed.start), order, argos);
    if (!first.legs || origin === fixed.start) return first;
    const other = await leaving(start, order, argos);
    return other.legs ? { ...other, legs: first.legs } : other;
  }
  return { known, standing, spot, route };
}

function page() {
  const box = document.createElement('div');
  box.className = 'course-map';
  box.innerHTML = `<canvas role="img" aria-label="서울 도로 지도"></canvas><div class="course-map-pins"></div>
    <div class="course-map-zoom"><button type="button" aria-label="지도 확대">+</button><button type="button" aria-label="지도 축소">−</button></div>`;
  return box;
}

/** 저장소의 장소는 점, 새 장소는 이름과 반경의 원, 고치는 자리는 십자다. */
function courseMarks(box, known) {
  const made = (className, text = '') => { const element = document.createElement('i'); element.className = className; element.textContent = text; element.hidden = true; return element; };
  const dots = known.map(stop => ({ stop, element: made('course-dot') })), cross = made('course-cross');
  let own = [], spot;
  const fill = () => box.replaceChildren(...own.flatMap(({ ring, pin }) => [ring, pin]), ...dots.map(({ element }) => element), cross);
  fill();
  return {
    set(places, at) {
      own = places.map(place => ({ place, ring: made('course-ring'), pin: made('course-pin', place.name) }));
      spot = at;
      fill();
    },
    draw(put, onMap, size) {
      box.style.setProperty('--dot', size + 'px');
      const metre = onMap([1, 0])[0] - onMap([0, 0])[0];
      for (const { stop, element } of dots) put(element, stop.at);
      for (const { place, ring, pin } of own) {
        put(ring, place.at); put(pin, place.at);
        ring.style.width = ring.style.height = 2 * place.radiusM * metre + 'px';
      }
      if (spot) put(cross, spot); else cross.hidden = true;
    },
  };
}

/** 도로망을 받는 동안 바탕을 덮는다. 못 받으면 다시 여는 판이 보이게 처음 화면을 돌려놓는다. */
async function openMap(configuration, box) {
  const before = [...document.body.childNodes];
  document.body.replaceChildren(box);
  try { return await readMap(configuration); }
  catch (error) { document.body.replaceChildren(...before); throw error; }
}

async function readMap(configuration) {
  const city = cityFor(configuration), base = import.meta.env.BASE_URL + city.path, index = await loadTileIndex(base), frame = operationFrame(index);
  const roads = roadSession(base);
  try { return { city, frame, roads, raster: await roads.largePicture(), grid: index.grid }; }
  catch (error) { roads.close(); throw error; }
}

export async function openCourseEditor(configuration) {
  const outside = window.parent, home = location.origin, send = message => outside.postMessage(message, home);
  const box = page(), canvas = box.querySelector('canvas'), zoom = box.querySelector('.course-map-zoom');
  const { city, frame, roads, raster, grid } = await openMap(configuration, box), course = courseRoads({ roads, frame });
  const marks = courseMarks(box.querySelector('.course-map-pins'), course.known);
  let shown = {}, asked = 0, moved, picking = false, screen;
  const view = operationMap({ canvas, raster, places: mapPlaces(city, frame, [0, 0]), presets: course.known, route: () => ({ paths: shown.paths, from: shown.from ?? course.known[0].at }),
    over: [zoom], drawn: (put, onMap, size) => { screen = onMap; marks.draw(put, onMap, size); } });
  const pick = on => { picking = on; box.toggleAttribute('data-picking', on); };
  /** 새 장소와 고른 코스의 길을 보인다. `at` 은 십자를 놓을 자리이고, `turn` 이 바뀌면 그 자리를 가운데에 둔다. */
  async function show({ places = [], route, at, turn: want }) {
    const turn = ++asked, centre = isAt(at) ? frame.point(at[1], at[0]) : undefined;
    marks.set(places.filter(isPlace).map(course.standing), centre);
    shown = {};
    if (centre && screen && want !== moved) { const [a, b] = screen(centre); view.move(canvas.clientWidth / 2 - a, canvas.clientHeight / 2 - b); }
    moved = want;
    view.paint();
    const found = route && await course.route({ ...route, places }).catch(() => undefined);
    if (!found || turn !== asked) return;
    shown = found;
    view.paint();
  }
  async function ask({ seq, spot, route }) {
    let found;
    try {
      if (isAt(spot)) found = await course.spot(spot);
      else if (route) { const { legs, metres, cut, off, reason } = await course.route(route); found = { legs, metres, cut, off, reason }; }
      else return;
    } catch (error) { console.error(error); found = { reason: 'lost' }; }
    send({ type: 'lq-argos/found', seq, found });
  }
  function receive({ origin, source, data }) {
    if (origin !== home || source !== outside) return;
    if (data?.type === 'lq-argos/pick') pick(Boolean(data.on));
    else if (data?.type === 'lq-argos/show') show(data);
    else if (data?.type === 'lq-argos/ask') ask(data);
  }
  mapGestures({ canvas, view, touched() {}, tap(a, b) {
    const at = picking && view.ground(a, b);
    if (!at) return;
    pick(false);
    send({ type: 'lq-argos/spot', at: centerOf([127, 38], [at[0] + grid.west - 200000, at[1] + 600000 - grid.north]).map(value => +value.toFixed(6)) });
  } });
  zoom.firstElementChild.onclick = () => view.zoom(1.4);
  zoom.lastElementChild.onclick = () => view.zoom(1 / 1.4);
  new ResizeObserver(view.resize).observe(canvas);
  view.resize();
  window.addEventListener('message', receive);
  addEventListener('pagehide', roads.close, { once: true });
  send({ type: 'lq-argos/ready' });
}
