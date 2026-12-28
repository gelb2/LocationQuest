// 정본: [목적지와 경유지](../../../../design/BATTLE-CANON.md#목적지와-경유지)
// 고른 길을 도로에 물어 거리와 선을 받는다. 늦게 온 답은 버린다.
import { stopToRoad } from '../operation-plan.js';
import { landingState } from '../start-preparation.js';

export const requestPlans = (roads, from, plans) => roads.request({
  from: from.at, plans: plans.map(plan => plan.stops.map(stopToRoad)),
});

/** `answered` 는 답을 받은 뒤, `lost` 는 길이 없을 때, `built` 는 고른 자리를 짓는 일이 나아가거나(`onlyPart`) 끝났을 때 할 일이다.
 * `counting()` 은 자동 출발을 세는 중인지다. 그동안에는 자동 출발이 갈 자리 하나만 짓고, 멈추면 고른 자리를 짓는다. */
export function routeAnswers({ roads, first, defaults, draft, signal, counting = () => false, answered, lost, built }) {
  let plans, rows, snapped, failed = false, currentId = 0, preview, preparedFor, preparedFresh;
  // 짓지 못한 자리는 다시 고를 때 새로 시작한다.
  const landing = landingState((at, fill, fresh) => preview?.(at, fill, fresh), onlyPart => {
    if (signal.aborted) return;
    if (landing.failed) preparedFor = undefined;
    built(onlyPart);
  });
  function prepareOrigin(at = draft.origin.at) { if (preview) landing.choose(counting() ? defaults.snapped : at, draft.fresh); }
  return {
    get plans() { return plans; },
    get rows() { return rows; },
    /** 도로에 맞춘 출발점. 답이 오기 전에는 비어 있다. */
    get snapped() { return snapped; },
    get failed() { return failed; },
    /** 고른 자리를 짓는 중인지(`busy`), 지은 몫(`part`), 짓지 못했는지(`failed`). */
    landing,
    /** 지금 짓는 자리가 고른 출발점과 다르다. 자동 출발이 갈 자리를 짓는 동안이다. */
    get elsewhere() { return counting() && !draft.untouched(first); },
    /** 고른 출발점을 다 지어 누르는 순간 떠날 수 있다. */
    get ready() { return !landing.busy && !landing.failed && !this.elsewhere; },
    row: () => rows?.[draft.at],
    ask() {
      plans = draft.plans();
      rows = snapped = undefined;
      failed = false;
      const id = ++currentId, late = () => id !== currentId || signal.aborted;
      if (draft.untouched(first)) {
        snapped = defaults.snapped;
        rows = defaults.routes;
        preparedFor = draft.origin;
        preparedFresh = draft.fresh;
        prepareOrigin(snapped);
        return;
      }
      // 경유지만 바꾸면 짓던 자리를 그대로 쓴다.
      if (preparedFor !== draft.origin || preparedFresh !== draft.fresh) prepareOrigin();
      preparedFor = draft.origin;
      preparedFresh = draft.fresh;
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
    follow(onPreview) { preview = onPreview; preparedFor = undefined; landing.forget(); },
    again() { prepareOrigin(snapped); },
  };
}
