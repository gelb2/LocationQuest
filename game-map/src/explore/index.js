// 정본: [공용 지도와 두 모드](../../../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드)
// 일반모드. 구역과 장소를 고르고 걷는 길을 그리며, 서울에서는 관광코스를 얹는다. 지도는 `map` 의 함수로만 묻고 옮긴다.
import { mountCourses } from './courses/index.js';
import { watchArea } from './places/area.js';
import { regionTitle } from './places/regions.js';
import { stopList } from './places/stops.js';
import { walkGuide } from './walk/guide.js';
import { locateButton } from './walk/locate.js';

export { courseLink } from './walk/next.js';

/** `map` 은 지금 보는 지도(view), 조각 지도의 틀(frame), 구역의 장소(places)·길(streets)·동네(areas) 자료, 장소를 바꿔 옮기기(moveTo), 지도나 모드를 바꾸는 중인지(busy)를 준다.
 * `elsewhere(구역)` 은 조각 지도가 아닐 때 그 구역을 새로 여는 일이다. */
export function openExplore({ city, region, chrome, stage, host, heading, status, note, box, locate, map, elsewhere }) {
  const titles = regionTitle({ city, region, chrome, stage, heading, pick: id => map.view().renderer?.tiled && !map.fixed ? moveRegion(id) : elsewhere(id) });
  const stops = stopList({ box, status, choose: index => select(index) });
  const guide = walkGuide({ status, note, view: () => { const { opened, ...now } = map.view(); return { ...now, home: titles.region.id === opened }; }, streets: map.streets, paused: () => courses?.open });
  const say = text => { status.textContent = text; chrome?.open(true); };

  function select(index, reveal = true) {
    const { renderer, data } = map.view(), place = data?.places.landmarks[index];
    if (!renderer || !place) return;
    // 내 위치를 켜도 보던 코스는 이어진다.
    if (!place.live) courses?.end();
    stops.pick(index);
    if (reveal) chrome?.open(true);
    renderer.focus(place);
    guide.aim(place);
    stops.mark(place);
    guide.draw();
  }
  /** 조각 지도에서 다른 구역의 동네로 옮긴다. 지도를 다시 열지 않는다. */
  async function moveRegion(id) {
    const next = city.regions.find(item => item.id === id), { ticket, renderer } = map.view();
    if (!next || !renderer?.tiled) return;
    courses?.end();
    const found = await map.places(id), now = map.view();
    if (ticket !== now.ticket || !now.renderer?.tiled) return;
    const [dx, dz] = map.frame().shift(id), moved = place => place.point ? { ...place, point: [place.point[0] + dx, place.point[1] + dz] } : place;
    const kept = now.data.places.landmarks.filter(place => place.live || place.id === 'mission' || place.done);
    const landmarks = [...kept, ...found.places.landmarks.map(moved)], [west, north, east, south] = found.manifest.focus ?? found.manifest.bounds;
    map.moveTo({ ...found, places: { ...found.places, landmarks } }, [(west + east) / 2 + dx, (north + south) / 2 + dz]);
    guide.reset();
    stops.drop(); stops.print(landmarks);
    titles.move(next);
    const address = new URLSearchParams(location.search);
    address.set('region', id); address.delete('spot'); address.delete('name');
    history.replaceState(null, '', '?' + address);
    // 받침이 있는 이름 뒤에는 '으로'를 붙인다. ㄹ 받침은 '로'다.
    const last = next.title.charCodeAt(next.title.length - 1) - 0xac00, tail = last >= 0 && last < 11172 && last % 28 && last % 28 !== 8 ? '으로' : '로';
    status.textContent = next.title + tail + ' 옮겼습니다.';
  }

  locateButton(locate, {
    status, tell: say, move: coords => map.view().live?.locate(coords),
    found() { const { data, live } = map.view(); select(data.places.landmarks.indexOf(live.self), false); },
    moved() { map.view().renderer?.refresh(); guide.draw(); },
  });
  titles.show();
  /** 관광코스가 지도에 시키는 일. */
  const courses = chrome && city.id === 'seoul' ? mountCourses({ stage, host, closePlaces: () => chrome.open(false), map: {
    ready: () => !map.busy() && Boolean(map.view().renderer?.tiled),
    point: (latitude, longitude) => map.frame().point(longitude, latitude),
    /** 구역의 장소를 내리고 코스의 장소를 세운다. 내 위치는 남긴다. */
    show(places, middle) {
      const { renderer, data } = map.view();
      stops.unpick(); guide.forget();
      renderer.moveTo([...places, ...data.places.landmarks.filter(place => place.live)], middle);
    },
    route: line => map.view().renderer.route(line),
    focus: place => map.view().renderer.focus(place),
    height: (x, z) => map.view().renderer.height(x, z),
    /** 구역의 장소를 되돌린다. 카메라는 보던 자리에 둔다. */
    back() {
      const { renderer, data } = map.view(), view = renderer.view();
      renderer.moveTo(data.places.landmarks, renderer.looking());
      renderer.restore(view);
    },
  } }) : undefined;
  return {
    titles, stops, guide, select, say,
    /** 지도의 표식을 눌렀다. 코스를 보는 동안에는 코스가 받는다. */
    press(index, ...rest) { if (!courses?.pick(index)) select(index, ...rest); },
    /** 지도나 모드를 바꾸기 앞서 부른다. */
    leave() { courses?.end(); },
    /** 조각 지도의 제목이 카메라를 따라가게 한다. */
    follow(rendered, signal) {
      watchArea({ areas: map.areas(), frame: map.frame, looking: rendered.looking, showing: () => map.view().renderer === rendered, outside: city.title + ' 밖', tell: titles.look, signal });
    },
  };
}
