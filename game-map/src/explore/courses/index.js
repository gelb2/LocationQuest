// 정본: [서울 관광코스](../../../../QUEST-COURSE-CANON.md#서울-관광코스) · [화면](../../../../design/UI-CANON.md#서울-관광코스-화면)
import { coursesFor, coursesReady } from './catalog.js';
import { makeBeat, makeSession } from './session.js';
import { makeView } from './view.js';
import { makeVisit } from './visit.js';

/** 보는 코스와 장소를 주소에 적는다. 자리(`at`)도 적어, 다시 열 때 로딩에서 그 자리의 지도를 받는다. 값이 없으면 지운다. */
export function addressWith(search, id, stop, at) {
  const query = new URLSearchParams(search);
  if (!id && !query.has('course')) return search;
  if (id) {
    for (const [key, value] of Object.entries({ course: id, stop, at: at.join(',') })) query.set(key, value);
    for (const key of ['spot', 'name', 'kind', 'tiles']) query.delete(key);
  } else for (const key of ['course', 'stop', 'at']) query.delete(key);
  return String(query) && '?' + query;
}

/**
 * 서울 탐색과 광주 탐색 지도에 걷기 코스를 붙인다. 지도는 넘겨받은 함수로만 움직인다.
 * `pick(번호)` 는 표식을 눌렀을 때, `suspend()` 는 지도를 바꿀 때, `end()` 는 구역을 바꾸거나 홈으로 돌아갈 때 부른다.
 */
export function mountCourses({ stage, host, map, city = 'seoul', closePlaces = () => {} }) {
  const body = document.body, courses = coursesFor(city);
  let view, beat, listed = false;
  function write(id, stop, at) {
    const next = addressWith(location.search, id, stop, at);
    if (next !== location.search) history.replaceState(history.state, '', location.pathname + next);
  }
  const session = makeSession({ map, write, list: courses, changed: () => { view.draw(); beat(Boolean(session.now())); } });
  beat = makeBeat(session.follow);
  view = makeView({ stage, session, closePlaces, courses });
  const visit = makeVisit({
    session, address: () => new URLSearchParams(location.search), show: on => view.show(on), forget: () => write(),
    // 모두 숨겼거나 기간이 끝났으면 단추도 없다.
    allowed: () => listed && courses.length > 0 && host.dataset.mode &&!body.hasAttribute('data-boot') && !body.hasAttribute('data-battle') && map.ready(),
  });

  const watch = new MutationObserver(() => {
    if (body.hasAttribute('data-places-open')) view.close();
    visit.look();
  });
  watch.observe(body, { attributes: true, attributeFilter: ['data-boot', 'data-battle', 'data-places-open'] });
  watch.observe(host, { attributes: true, attributeFilter: ['data-mode'] });
  for (const type of ['pointerdown', 'wheel']) host.addEventListener(type, session.hold, { passive: true });
  addEventListener('popstate', visit.moved);
  // 단추와 주소에 적힌 코스는 받은 목록으로 연다. 받지 못하면 저장소 목록이다.
  coursesReady(city).then(() => { listed = true; visit.look(); });
  const dispose = () => {
    watch.disconnect();
    for (const type of ['pointerdown', 'wheel']) host.removeEventListener(type, session.hold);
    removeEventListener('popstate', visit.moved);
    session.end();
    view.close();
  };
  return { pick: session.pick, suspend: visit.moved, end: () => session.end(), dispose, look: visit.look, get open() { return Boolean(session.now()); } };
}
