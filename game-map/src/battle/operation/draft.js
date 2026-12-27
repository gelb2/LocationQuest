// 정본: [목적지와 경유지](../../../../design/BATTLE-CANON.md#목적지와-경유지)
// 고른 출발점과 길. 화면과 도로는 모른다.
import { course } from '../argos-course.js';
import { partner } from '../../../../src/shared/argos-course/order.mjs';
import { operationStops, presetsFromStart, restoreStops } from '../operation-plan.js';

/** `initial` 은 처음 출발점이다. */
export function routeDraft({ argos, initial }) {
  const choices = [...argos.plans, { id: 'custom', label: '직접 짜기' }];
  let origin = initial, fresh = false, selected = course.autoPlan, custom = [], resumed, customMode = false;
  /** 직접 고른 길의 경유지. 홍대입구와 대흥동은 함께 들어간다. */
  const picked = () => resumed?.plan === 'custom' ? resumed.stops.slice(0, -1) : operationStops(custom, origin, argos).slice(0, -1);
  return {
    get origin() { return origin; },
    /** 방문 기록 없이 처음부터 간다. */
    get fresh() { return fresh; },
    /** 고른 길의 차례. */
    get at() { return choices.findIndex(({ id }) => id === selected); },
    /** 고를 수 있는 길의 번호와 이름. 마지막은 직접 짜는 길이다. */
    choices,
    /** 지금 장소를 누르면 경유지가 되는가. */
    get customMode() { return customMode; },
    get resumed() { return Boolean(resumed); },
    /** 손대지 않아 미리 계산한 길을 그대로 쓰는가. */
    untouched: first => origin === first && !resumed && custom.length === 0,
    chosen: stop => customMode ? picked().some(item => item.id && item.id === stop.id) : origin.id === stop.id,
    plans() {
      return [...presetsFromStart(argos, origin, resumed), { id: 'custom', stops: [...picked(), argos.final] }];
    },
    select(id) { selected = id; customMode = selected === 'custom'; },
    editOrigin() { customMode = false; },
    /** 장소를 출발점이나 경유지로 삼는다. 바뀐 것이 없으면 거짓이다. */
    pick(stop) {
      if (!customMode) { origin = stop; resumed = undefined; }
      else if (stop.id === argos.final.id || stop.id === origin.id) return false;
      else if (picked().some(item => item.id === stop.id)) custom = custom.filter(({ id }) => !id || id !== stop.id && id !== partner(stop.id));
      else custom = [...custom, stop];
      if (customMode && resumed?.plan === 'custom') resumed = undefined;
      return true;
    },
    clear() { custom = []; if (resumed?.plan === 'custom') resumed = undefined; },
    resume(saved) {
      fresh = false; origin = { ...saved.origin, name: argos.candidates.find(place => place.id === saved.origin.id)?.name ?? saved.origin.name };
      resumed = { plan: saved.plan, stops: restoreStops(saved.stops, origin, argos) };
      custom = saved.plan === 'custom' ? resumed.stops.slice(0, -1) : [];
      selected = saved.plan; customMode = selected === 'custom';
    },
    restart() { fresh = true; origin = initial; selected = course.autoPlan; customMode = false; custom = []; resumed = undefined; },
  };
}
