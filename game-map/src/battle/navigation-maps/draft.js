// 정본: [목적지와 경유지](../../../../design/BATTLE-CANON.md#목적지와-경유지)
// 출발하기 전에 고치는 갈 곳의 차례와 그 길. 고치지 않는 동안(live)에는 지금 달리는 길을 그대로 따른다.
import { bound } from '../../../../src/shared/argos-course/order.mjs';
import { editStops, withFinal } from '../argos-plans.js';
import { visitOrder } from '../navigation-stops.js';

/** `changed()` 는 갈 곳이 바뀐 뒤, `answered()` 는 길찾기의 답이 온 뒤에 부른다. */
export function routeDraft({ nav, argos, routes: { set, departing, chosen: activePlan }, isOpen, changed, answered }) {
  let stops = [], previewStops = [], paths = [], total, chosen, editing, request = 0;
  const order = () => argos ? stops : visitOrder(stops);
  const live = () => argos && !editing;
  // 대흥동으로 가는 길에서는 무엇을 고쳐도 대흥동이 먼저다.
  function edit(next) { stops = argos ? withFinal(next, argos, bound(nav.stops)) : next; chosen = undefined; editing = true; }
  function refresh() {
    const wanted = ++request;
    paths = []; total = undefined;
    previewStops = argos && !live() ? departing(order()) : order();
    changed();
    if (!stops.length || live()) return;
    nav.preview(previewStops, (lines, length) => {
      if (wanted !== request || !isOpen()) return;
      paths = lines; total = length;
      answered();
    });
  }
  return {
    get stops() { return stops; }, get chosen() { return chosen; }, get live() { return live(); }, refresh,
    get paths() { return live() ? nav.paths : paths; },
    /** 첫 줄에서 이미 지난 점의 수. */
    get passed() { return live() ? nav.cursor : 0; },
    get length() { return live() ? nav.paths.length ? nav.remaining + nav.followingMetres : undefined : total; },
    get listed() { return argos && !live() ? previewStops : stops; },
    start() {
      stops = argos ? nav.stops : nav.stops.length ? [nav.stops.at(-1), ...nav.stops.slice(0, -1)] : [];
      chosen = activePlan(); editing = false;
    },
    /** 달리는 동안 갈 곳이 바뀌었으면 따라가고 참을 준다. */
    follow() {
      if (!live() || stops === nav.stops) return false;
      stops = nav.stops; chosen = activePlan();
      return true;
    },
    pick(plan) { stops = departing(plan.stops); chosen = plan.id; editing = true; },
    clear() {
      edit(argos ? [argos.final] : []);
      if (!argos) set(stops);
    },
    drop(i) { edit(editStops(stops, i, -1)); },
    move(from, target, at) { edit(editStops(stops, from, target, at)); },
    include(stop) {
      if (argos) { edit([...stops, stop]); return; }
      if (!editing) { stops = []; editing = true; }
      stops.push(stop);
    },
    send() {
      if (argos && !editing) return;
      const preset = argos?.plans.find(plan => plan.id === chosen);
      set(preset ? preset.stops : order(), chosen);
    },
  };
}
