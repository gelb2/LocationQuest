// 정본: [목적지와 경유지](../../../../design/BATTLE-CANON.md#목적지와-경유지)
// 갈 곳을 고르는 큰 지도의 창. 조각들을 만들어 잇는다.
import { tankRoot } from '../../../../game-mode/src/tank/hull.js';
import { placeName, relabel, say } from '../../shared/copy/index.js';
import { mapItinerary } from '../navigation-map-places.js';
import { routeDraft } from './draft.js';
import { mapGestures } from './gestures.js';
import { mapNames } from './names.js';
import { mapPainter } from './paint.js';
import { mapPins } from './pins.js';
import { planChoices } from './plans.js';
import { mapView } from './view.js';

function sheet() {
  const dialog = document.createElement('dialog');
  dialog.id = 'battle-navigation'; dialog.dataset.sayLabel = '목적지'; dialog.dataset.tongue = ''; dialog.setAttribute('aria-label', say('목적지'));
  dialog.innerHTML = '<div><canvas data-say-label="도시 지도"></canvas><footer><output></output><button type="button" data-say="경유지 지우기"></button><button type="button" data-say="출발" autofocus></button></footer></div>';
  relabel(dialog);
  document.getElementById('battle-hud').append(dialog);
  return dialog;
}

export function largeMap(nav, button, name, contains, routes, contacts, places, presets, argos, visited) {
  const dialog = sheet(), canvas = dialog.querySelector('canvas'), ctx = canvas.getContext('2d');
  const [clear, go] = dialog.querySelectorAll('button'), distance = dialog.querySelector('output'), footer = dialog.querySelector('footer');
  const isOpen = () => dialog.open, view = mapView(canvas, nav, tankRoot.position);
  const plans = argos && planChoices(argos.plans, distance, plan => {
    draft.pick(plan);
    if (view.ready) centre();
    draft.refresh();
  });
  const names = mapNames(ctx, places, presets, visited), { words } = names, pins = mapPins({ ctx, view, words, name, visited, numbered: Boolean(argos) });
  const draft = routeDraft({ nav, argos, routes, isOpen, changed, answered() { showRoute(); paint(); } });
  const picture = mapPainter({ ctx, view, names, contacts, draft, pins, name });
  let here, planContext, opening, retry, drawn = -Infinity;
  function paint(now = performance.now()) {
    if (!dialog.open || !view.ready) return;
    drawn = now; picture(now, hand);
  }
  function centre() {
    view.centre(argos?.final.at ?? draft.stops[0]?.at, argos ? presets.concat(draft.stops) : []);
    paint();
  }
  function showRoute() {
    const { listed, length } = draft, text = listed.length ? mapItinerary(here, listed, name, length, Boolean(argos)) : placeName(here ?? '');
    if (distance.textContent !== text) distance.textContent = text;
  }
  function changed() {
    const { stops } = draft;
    if (argos) { names.selected(stops); plans.press(draft.chosen); }
    go.disabled = !stops.length;
    clear.disabled = stops.length <= (argos ? 1 : 0);
    showRoute(); paint();
  }
  function release() {
    if (!opening) return;
    opening = undefined;
    plans?.cancel();
    hand.letGo();
    view.release();
    nav.releaseLargePicture?.();
  }
  function close() {
    if (!dialog.open) return;
    release();
    dialog.close();
  }
  /** 찍은 곳에서 13px, 손가락으로 누르는 낮은 화면에서는 22px 안에 있는 추천 장소, 없으면 그 자리. */
  function tap(a, b) {
    const { x, z, scale } = view, at = [x + a / scale, z + b / scale];
    let preset, radius = view.compact ? 22 : 13;
    for (const stop of presets) {
      const reach = Math.hypot(at[0] - stop.at[0], at[1] - stop.at[1]) * scale;
      if (reach < radius) { radius = reach; preset = stop; }
    }
    if (!preset && !contains(...at)) return;
    draft.include(preset ?? { at, name: name(...at) });
    draft.refresh();
  }
  /** 다른 핀 위에 놓으면 차례를 바꾸고, 직접 찍은 핀은 빈 땅으로 옮긴다. */
  function carry(from, a, b) {
    const { x, z, scale } = view, at = [x + a / scale, z + b / scale], { stops } = draft;
    const target = pins.at(a, b, from), move = !stops[from].id && contains(...at) ? at : undefined;
    if (target >= 0 || move) draft.move(from, target, move);
    draft.refresh();
  }
  const hand = mapGestures(canvas, view, {
    pinned: Boolean(argos), grab: (a, b) => pins.at(a, b), fixed: i => draft.stops[i].final,
    held(i) { draft.drop(i); draft.refresh(); }, carry, tap, paint: () => paint(),
  });
  function resize() {
    if (!dialog.open || !view.ready) return;
    // 낮은 가로 화면에서는 단추 칸이 지도 옆에 선다(battle.css).
    view.resize(footer.offsetTop < canvas.clientHeight / 2);
    centre();
  }
  const measure = new ResizeObserver(resize);
  measure.observe(canvas);
  function loadMap() {
    const opened = opening;
    if (retry) retry.hidden = true;
    nav.showMap?.();
    nav.showLargeMap(map => {
      if (opened !== opening || !dialog.open) return;
      view.city(map);
      resize();
    }, () => {
      if (opened !== opening || !dialog.open) return;
      nav.releaseLargePicture?.();
      if (!retry) {
        retry = document.createElement('button');
        retry.type = 'button';
        retry.dataset.say = '다시 시도';
        retry.textContent = say(retry.dataset.say);
        clear.before(retry);
        retry.addEventListener('click', () => { if (opening && dialog.open && !retry.hidden) loadMap(); });
      }
      retry.hidden = false;
    });
  }
  button.addEventListener('click', () => {
    if (dialog.open) return;
    planContext = routes.returning?.();
    draft.start(); hand.opened(); dialog.showModal(); draft.refresh();
    opening = {};
    loadMap();
    plans?.measure(nav, routes.departing, isOpen);
  });
  dialog.addEventListener('click', event => { if (event.target === dialog) close(); });
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dialog.addEventListener('close', () => { if (!dialog.open) release(); });
  clear.addEventListener('click', () => { draft.clear(); draft.refresh(); });
  go.addEventListener('click', () => { draft.send(); close(); });
  return {
    dongs(value) { words.setDongs(value); if (dialog.open) showRoute(); },
    current(id, label) { here = label; words.setCurrent(id, label); if (dialog.open) showRoute(); },
    roads(data) { view.roads(data.paths); words.setBridges(data.bridges); },
    draw(now) {
      if (!dialog.open) return;
      if (draft.follow()) draft.refresh();
      else if (now - drawn >= 100) { if (draft.live) showRoute(); paint(now); }
      const returning = routes.returning?.();
      if (returning !== planContext) {
        planContext = returning;
        plans?.measure(nav, routes.departing, isOpen);
      }
    },
    close,
    dispose() { release(); hand.dispose(); measure.disconnect(); dialog.remove(); },
  };
}
