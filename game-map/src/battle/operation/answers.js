// 정본: [목적지와 경유지](../../../../design/BATTLE-CANON.md#목적지와-경유지)
// 고른 길을 도로에 물어 거리와 선을 받는다. 늦게 온 답은 버린다.
import { stopToRoad } from '../operation-plan.js';

export const requestPlans = (roads, from, plans) => roads.request({
  from: from.at, plans: plans.map(plan => plan.stops.map(stopToRoad)),
});

/** `answered` 는 답을 받은 뒤, `lost` 는 길이 없을 때 할 일이다. */
export function routeAnswers({ roads, first, defaults, draft, signal, answered, lost }) {
  let plans, rows, snapped, failed = false, currentId = 0, preview, previewed;
  function prepareOrigin(at = draft.origin.at) {
    if (!preview || previewed === at) return;
    previewed = at;
    preview(at);
  }
  return {
    get plans() { return plans; },
    get rows() { return rows; },
    /** 도로에 맞춘 출발점. 답이 오기 전에는 비어 있다. */
    get snapped() { return snapped; },
    get failed() { return failed; },
    row: () => rows?.[draft.at],
    ask() {
      plans = draft.plans();
      rows = snapped = undefined;
      failed = false;
      const id = ++currentId, late = () => id !== currentId || signal.aborted;
      if (draft.untouched(first)) {
        snapped = defaults.snapped;
        rows = defaults.routes;
        prepareOrigin(snapped);
        return;
      }
      prepareOrigin();
      requestPlans(roads, draft.origin, plans).then(data => {
        if (late()) return;
        snapped = data.snapped; rows = data.routes; prepareOrigin(snapped); answered();
      }, () => {
        if (late()) return;
        failed = true;
        lost();
      });
    },
    /** 출발점이 바뀔 때마다 지도를 미리 열 함수를 받는다. */
    follow(onPreview) { preview = onPreview; },
    again() { prepareOrigin(snapped); },
  };
}
