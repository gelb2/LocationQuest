// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
import { course, isCourse } from './argos-course.js';
import { sillim } from './argos-order.js';
import { withFinal } from './argos-plans.js';
import { bound, hongdae } from '../../../src/shared/argos-course/order.mjs';
import { openCourses } from '../../../src/shared/argos-course/own.mjs';
import { argosLine } from './copy/argos.js';
import { placeName } from '../shared/copy/index.js';

const key = 'lq:argos-operation';
const point = value => Array.isArray(value) && value.length === 2 && value.every(n => Number.isFinite(n) && Math.abs(n) < 100000);
const name = value => typeof value === 'string' && value.length > 0 && value.length <= 100;
const pin = value => point(value?.at) && name(value.name) && (value.id === undefined || typeof value.id === 'string');

export function readOperation(storage) {
  try {
    const value = JSON.parse(storage?.getItem(key));
    if (value?.version === 1 && pin(value.origin) && name(value.plan) &&
        Array.isArray(value.stops) &&
        value.stops.every(stop => typeof stop === 'string' || pin(stop)) && value.stops.at(-1) === sillim) return value.plan === 'custom' || isCourse(value.plan) ? value : onDefault(value);
  } catch {}
}

/** 운영 화면에서 지운 코스로 저장한 작전. 출발지는 그대로 두고 자동 투입의 코스로 잇는다. */
function onDefault(value) {
  const { stops } = openCourses(course).find(({ id }) => id === course.autoPlan);
  return { ...value, plan: course.autoPlan, stops: stops.filter(id => id !== value.origin.id) };
}

export function saveOperation(storage, value) {
  // 열 초 동안 입력이 없어서 출발해도 사용자가 저장한 길은 유지한다.
  if (value.automatic && readOperation(storage)) return;
  const { origin, plan, stops } = value;
  try { storage?.setItem(key, JSON.stringify({ version: 1, origin, plan, stops })); } catch {}
}

/** 출발지를 뺀 갈 곳. 홍대입구에서 출발하면 대흥동부터 간다. */
export function operationStops(stops, origin, argos) {
  return withFinal(stops.filter(stop => !stop.id || stop.id !== origin.id), argos, origin.id === hongdae);
}

export function presetsFromStart(argos, origin, resumed) {
  return argos.plans.map(plan => ({ ...plan,
    stops: plan.id === resumed?.plan ? resumed.stops : operationStops(plan.stops, origin, argos),
  }));
}

/** 저장한 갈 곳. 대흥동으로 가던 길이면 대흥동부터 잇는다. */
export function restoreStops(stops, origin, argos) {
  const pending = (stops.length > 1 && stops[0] === origin.id ? stops.slice(1) : stops)
    .map(stop => typeof stop === 'string' ? argos.candidates.find(place => place.id === stop) : stop).filter(Boolean);
  return withFinal(pending, argos, origin.id === hongdae || bound(pending));
}

export const defaultOrigin = argos => argos.candidates.find(stop => stop.id === course.origin);
export const stopToRoad = ({ at, tier, radiusM }) => [...at, tier && tier !== 'CORE' ? radiusM : 0];
export const encodeStop = ({ id, name, at }) => id ?? { name: name || '경유지', at };

// 화면이 다시 열릴 때 지도 원점이 바뀔 수 있다. 이름 없는 핀도 도로망의 좌표로 보관한다.
export function packStops(stops, [x, z]) {
  return stops.map(stop => encodeStop({ ...stop, at: [stop.at[0] - x, stop.at[1] - z] }));
}

export function unpackStops(stops, presets, [x, z]) {
  return stops.map(stop => typeof stop === 'string' ? presets.get(stop)
    : { ...stop, at: [stop.at[0] + x, stop.at[1] + z] }).filter(Boolean);
}

export function roadGrid(index, region) {
  const [east, north] = index.regions[region];
  return [index.grid.west - east, north - index.grid.north];
}

export function operationStart(operation, index, region) {
  const [x, z] = roadGrid(index, region), [a, b] = operation.origin.at;
  return { at: [a + x, b + z], yaw: operation.yaw ?? Math.PI };
}

export function operationClock(now, duration = course.autoSeconds * 1000) {
  let ends = now + duration, running = true, held = false;
  return {
    stop() { running = false; },
    /** 화면이 가려진 동안은 세지 않는다. */
    hold() { held = true; },
    /** 처음부터 새로 센다. */
    restart(at) { held = false; ends = at + duration; },
    read(at) { return running ? Math.max(0, Math.ceil((held ? duration : ends - at) / 1000)) : undefined; },
  };
}

/** 다른 앱에 갔다 오면 기다리는 시간을 새로 센다. */
export function holdWhileHidden(clock, page, signal, now = () => performance.now()) {
  const follow = () => { if (page.hidden) clock.hold(); else clock.restart(now()); };
  page.addEventListener('visibilitychange', follow, { signal });
  if (page.hidden) clock.hold();
}

export function operationLog({ automatic, origin, names, metres }) {
  if (automatic) return [argosLine('automatic')];
  const STOPS = [origin.name, ...names].map(placeName).join(' → ');
  return [
    argosLine('origin', { NAME: placeName(origin.name) }),
    Number.isFinite(metres) ? argosLine('route', { STOPS, KM: (metres / 1000).toFixed(1) }) : argosLine('routeOnly', { STOPS }),
  ];
}
