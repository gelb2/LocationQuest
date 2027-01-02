// 정본: [공용 지도와 두 모드](../../../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드)
// 일반모드. 구역과 장소를 고르고 걷는 길을 그리며, 서울과 광주에서는 걷기 코스를 얹는다. 지도는 `map` 의 함수로만 묻고 옮긴다.
import { regionAddress } from '../mapped/mode-address.js';
import { regionMoves } from '../mapped/region-moves.js';
import { mountCourses } from './courses/index.js';
import { mountEvents } from './events/index.js';
import { placeName, say as said, written } from '../shared/copy/index.js';
import { watchArea } from './places/area.js';
import { watchWater } from './places/water.js';
import { regionTitle } from './places/regions.js';
import { stopList } from './places/stops.js';
import { walkGuide } from './walk/guide.js';
import { locateButton } from './walk/locate.js';

export { courseLink } from './walk/next.js';

export const loadMapTools = () => import('../world-real/map/explore-tools.js');
export const prepareMapAmbience = () =>
  import('../sound/ambience-synth.js').then(module => module.prepareAmbience());

/** `map` 은 지금 보는 지도(view), 조각 지도의 틀(frame), 구역의 장소(places)·길(streets)·동네(areas) 자료, 장소를 바꿔 옮기기(moveTo), 지도나 모드를 바꾸는 중인지(busy), 전투나 첫 화면을 보는 중인지(offstage), 뒤에 둔 것까지 연 지도 모두(views), 다른 동네를 골랐음을 알리기(picked)를 준다.
 * `areasAround` 는 2D 지도가 이어 그리는 도시들의 동네 자료다.
 * `elsewhere(구역)` 은 조각 지도가 아닐 때 그 구역을 새로 여는 일이다. */
export function openExplore({ city, region, chrome, stage, host, heading, status, note, box, locate, map, elsewhere }) {
  /** 조각을 그려 도시 어디로든 가는 지도인지. 3D 조각 지도와, 같은 조각을 그리는 2D 지도다. */
  const roams = () => { const { renderer } = map.view(); return Boolean(renderer?.tiled || renderer?.wide); };
  let wanted;
  const write = text => written(status, at => { at.textContent = text(); });
  const tell = line => write(() => said(line)), titles = regionTitle({ city, region, chrome, stage, host, heading, pick: id => roams() && !map.fixed ? moveRegion(id) : elsewhere(id) });
  const stops = stopList({ box, status, tell, choose: index => select(index) });
  const guide = walkGuide({ status, note, view: map.view, streets: map.streets, paused: () => courses?.open });
  const say = text => { tell(text); chrome?.open(true); };

  function select(index, reveal = true) {
    const { renderer, data } = map.view(), place = data?.places.landmarks[index];
    if (!renderer || !place) return;
    events?.drop(place);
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
  const moveRegion = regionMoves({
    async load(id) {
      if (wanted?.region !== id) wanted = undefined;
      map.picked();
      events?.leave();
      courses?.end();
      const { ticket } = map.view();
      return { found: await map.places(id), ticket };
    },
    show(id, { found, ticket }) {
      const now = map.view(), place = wanted?.region === id ? wanted.place : undefined;
      wanted = undefined;
      if (ticket !== now.ticket || !roams()) return;
      showMoved(city.regions.find(item => item.id === id), found, now);
      if (place) select(map.view().data.places.landmarks.findIndex(item => item.id === place));
    },
    failed(id, error) {
      wanted = undefined;
      console.error(error);
      // 목록에는 고른 이름이 먼저 적힌다. 지도가 있는 구역으로 되돌린다.
      titles.show();
      const { title } = city.regions.find(item => item.id === id);
      write(() => said('{NAME} 지도 자료를 받지 못해 옮기지 못했습니다. 목록에서 다시 고르세요.', { NAME: placeName(title) }));
      chrome?.open(true);
    },
  });
  function showMoved(next, found, now) {
    const { id } = next;
    const [dx, dz] = map.frame().shift(id), moved = place => place.point ? { ...place, point: [place.point[0] + dx, place.point[1] + dz] } : place;
    const kept = now.data.places.landmarks.filter(place => place.live || place.id === 'mission' || place.done);
    const landmarks = [...kept, ...found.places.landmarks.map(moved)], [west, north, east, south] = found.manifest.focus ?? found.manifest.bounds;
    map.moveTo({ ...found, places: { ...found.places, landmarks } }, [(west + east) / 2 + dx, (north + south) / 2 + dz]);
    guide.reset(id === now.opened ? undefined : [dx, dz]);
    stops.drop(); stops.print(landmarks);
    events?.look();
    titles.move(next);
    history.replaceState(null, '', regionAddress(location.search, id));
    // 받침이 있는 이름 뒤에는 '으로'를 붙인다. ㄹ 받침은 '로'다.
    const last = next.title.charCodeAt(next.title.length - 1) - 0xac00, tail = last >= 0 && last < 11172 && last % 28 && last % 28 !== 8 ? '으로' : '로';
    write(() => said(tail === '으로' ? '{NAME}으로 옮겼습니다.' : '{NAME}로 옮겼습니다.', { NAME: placeName(next.title) }));
  }

  const closeLocation = locateButton(locate, {
    tell, offstage: map.offstage, open: () => chrome?.open(true), move: coords => Boolean(map.view().live?.locate(coords)),
    found() { const { data, live } = map.view(); select(data.places.landmarks.indexOf(live.self), false); },
    moved() { map.view().renderer?.refresh(); guide.draw(); },
    off() {
      const { data, live } = map.view();
      if (live && data?.places.landmarks[stops.selected] === live.self) stops.unpick();
      // 2D 지도를 보는 동안 뒤에 둔 3D 지도에서도 지운다. 코스를 보는 중이면 코스의 길은 둔다.
      for (const view of map.views()) {
        if (view.live) view.live.self.point = undefined;
        if (!courses?.open) view.renderer?.route();
        view.renderer?.refresh();
      }
      guide.stop();
    },
  });
  titles.show();
  /** 관광코스가 지도에 시키는 일. */
  const courses = chrome && ['seoul', 'gwangju'].includes(city.id) ? mountCourses({ stage, host, city: city.id, closePlaces: () => chrome.open(false), map: {
    // 코스가 옮긴 자리의 조각을 기다리는 동안에도 다음 장소를 받는다.
    ready: () => (!map.busy() || map.moving()) && roams(),
    point: (latitude, longitude) => map.frame().point(longitude, latitude),
    /** 구역의 장소를 내리고 코스의 장소를 세운다. 내 위치는 남긴다. */
    show(places, middle) {
      events?.leave();
      const { renderer, data } = map.view();
      stops.unpick(); guide.forget();
      renderer.moveTo([...places, ...data.places.landmarks.filter(place => place.live)], middle);
    },
    route: line => map.view().renderer.route(line),
    focus(place) { map.view().renderer.focus(place); map.stand(); },
    height: (x, z) => map.view().renderer.height(x, z),
    /** 구역의 장소를 되돌린다. 카메라는 보던 자리에 둔다. */
    back() {
      const { renderer, data } = map.view(), view = renderer.view();
      renderer.moveTo(data.places.landmarks, renderer.looking());
      renderer.restore(view);
    },
  } }) : undefined;
  /** 서울 행사가 지도에 시키는 일. */
  const events = chrome ? mountEvents({ after: box, picker: chrome.picker, host, home: city.id === 'seoul', map: {
    // 고른 자리의 조각을 기다리는 동안에도 목록을 둔다. 숨기면 목록이 짧아져 고른 줄에서 밀려난다.
    ready: () => (!map.busy() || map.moving()) && roams(),
    point: (latitude, longitude) => map.frame().point(longitude, latitude),
    looking: () => map.view().renderer.looking(),
    /** 고른 행사나 가 볼 곳으로 간다. 구역의 장소는 그대로 둔다. */
    show(place, keepView) {
      courses?.end();
      const { renderer } = map.view();
      stops.unpick(); guide.forget(); renderer.route();
      place.baseY = renderer.height(...place.point);
      const view = keepView && renderer.view();
      renderer.focus(place);
      if (view) renderer.restore(view);
      else map.stand();
      write(() => said('{NAME} 자리를 표시합니다.', { NAME: place.named() }));
    },
    coords: map.coords,
    renderer: () => map.view().renderer,
    signs: () => map.view().renderer.signs,
    stops: () => map.view().data.places.landmarks,
    touring: () => Boolean(courses?.open),
    reveal: () => chrome.open(true),
    view: () => map.view().renderer.view(),
    restore: state => map.view().renderer.restore(state),
  } }) : undefined;
  return {
    titles, stops, guide, select, say,
    /** 지도의 표식을 눌렀다. 코스를 보는 동안에는 코스가 받는다. */
    press(index, ...rest) { if (!courses?.pick(index)) select(index, ...rest); },
    /** 2D 지도에서 다른 구역의 핀을 눌렀다. 이 도시의 구역이면 그 구역으로 바꿔 장소를 고르고, 다른 도시의 장소는 자리만 표시한다. */
    visit(pin) {
      const { from, title } = pin;
      if (from.city === city.id && from.region !== titles.region.id && !map.fixed) {
        wanted = { region: from.region, place: from.id };
        moveRegion(from.region);
        return;
      }
      const { renderer } = map.view();
      if (!renderer) return;
      courses?.end(); events?.drop(pin);
      stops.unpick(); guide.forget(); renderer.route();
      renderer.focus(pin);
      chrome?.open(true);
      write(() => said('{NAME} 자리를 표시합니다.', { NAME: placeName(title) }));
    },
    /** 둘러보기 안에서 2D와 3D를 바꾸면 진행 중인 카메라 이동만 멈춘다. */
    changeView() { courses?.suspend(); events?.pause(); },
    nearPin: () => events?.pin(),
    resumePin: pin => events?.resume(pin),
    /** 둘러보기를 떠날 때 고른 것을 지운다. */
    leave() { closeLocation(); courses?.end(); events?.leave(); },
    /** 둘러보기 문서를 닫을 때 구독·관찰자까지 모두 해제한다. */
    dispose() { closeLocation(); if (courses?.dispose) courses.dispose(); else courses?.end(); events?.leave(); },
    /** 지도나 모드를 바꾸는 일이 끝난 뒤에 부른다. */
    rested() { courses?.look(); events?.look(); },
    /** 조각 지도의 제목이 카메라를 따라가게 한다. */
    follow(rendered, signal) {
      watchArea({ areas: rendered.wide ? map.areasAround() : map.areas(), frame: map.frame, looking: rendered.looking, onJump: rendered.onJump, showing: () => map.view().renderer === rendered, outside: city.title + ' 밖', tell: titles.look, signal });
      events?.follow(signal, rendered);
      watchWater({ wet: rendered.wet, looking: rendered.looking, showing: () => map.view().renderer === rendered, host, signal });
    },
  };
}
