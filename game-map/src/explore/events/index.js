// 정본: [지도의 서울 행사](../../../../design/UI-CANON.md#지도의-서울-행사)
import { language, say, written } from '../../shared/copy/index.js';
import { boxOf } from '../../../../game-mode/src/landscape.js';
import { koreanDay, openEvents } from '../../shared/seoul-events.js';
import { standaloneMode } from '../../shared/entry-pass.js';
import { districtIds, districtName, say as districtWords } from '../../../../src/features/manage-sources/districts/words.mjs';
import { clearSpot, placeBeside } from './beside.js';
import { eventsForView, feeText, nearby, sourceLink, spanText } from './list.js';
import { drawings, markOf, marksAround } from './marks.js';

const make = (tag, className) => Object.assign(document.createElement(tag), { className });
const inTongue = text => typeof text === 'string' ? text : text?.[language()] ?? text?.ko;
const nameOf = entry => inTongue(entry.title ?? entry.name);
function withListOnly(mapped, listOnly = []) {
  const ids = new Set(mapped.map(({ id }) => id));
  return [...mapped, ...listOnly.filter(({ id }) => !ids.has(id))];
}
let reader, directory;
const getReader = () => reader ??= import('../../../../public/source-reader/reader.mjs').catch(() => { reader = undefined; });
const getDirectory = () => directory ??= fetch('/seoul-events/reader-directory.json')
  .then(response => {
    if (response.ok) return response.json();
    directory = undefined;
    return undefined;
  })
  .catch(() => { directory = undefined; });

/**
 * 서울의 행사와 가 볼 곳을 지도에 마크로 세우고, 장소 판의 장소 목록 아래에 가까운 차례로 싣는다. 지도는 넘겨받은 함수로만 움직인다. 첫 화면은 막 안에서 목록을 받아 둔다.
 * `pause()` 는 보기 전환, `leave()` 는 구역을 바꾸거나 둘러보기를 떠날 때, `drop()` 은 다른 장소를 골랐을 때, `look()` 은 그 일이 끝난 뒤에, `follow(신호)` 는 조각 지도가 섰을 때 부른다.
 */
export function mountEvents({ after, picker, host, map, home = true, book = openEvents }) {
  const body = document.body, box = make('section', 'near-events'), rows = make('div', 'stops'), spots = make('div', 'stops');
  const text = (tag, className, fill) => written(make(tag, className), at => { at.textContent = fill(); });
  const districtText = (key, nearby) => pickerForDistrict?.value ? inTongue(districtWords[key]) : say(nearby);
  const directoryLabel = '서울 25개 구 행사와 가 볼 곳';
  const pickerForDistrict = standaloneMode(globalThis.window ?? globalThis) === 'explore' ? make('select', 'near-all') : undefined;
  const head = text('h3', '', () => districtText('events', '지금 이 근처 행사'));
  const more = text('h3', '', () => districtText('places', '이 근처 가 볼 곳'));
  const none = text('p', 'near-none', () => districtText('none', '이 근처에서 열리는 행사가 없습니다.'));
  const all = pickerForDistrict ? written(pickerForDistrict, select => {
    select.setAttribute('aria-label', say(directoryLabel));
    const previous = select.value, lang = language();
    select.replaceChildren(new Option(say(directoryLabel), ''), ...districtIds.map(id => new Option(districtName(id, lang), id)));
    select.value = previous;
  }) : written(make('a', 'near-all'), at => { at.textContent = say(directoryLabel); at.href = `/${language()}/seoul`; });
  let settling = new AbortController(), found = { events: [], places: [] }, atlasDirectory, chosen, pending, drawn = '', stood = [], middle;
  let asked = home && new URLSearchParams(location.search).get('event'), requested = false, attached;
  const access = make('div', 'near-access');
  access.hidden = box.hidden = true;
  access.append(all); picker.insertBefore(access, picker.firstElementChild);
  box.append(head, rows, none, more, spots); after.after(box);
  pickerForDistrict?.addEventListener('change', () => {
    if (chosen && !selectable(chosen.entry.start ? 'event' : 'place').includes(chosen.entry)) leave();
    look();
  });
  const ready = () => host.dataset.mode && !body.hasAttribute('data-boot') && !body.hasAttribute('data-battle') && map.ready();
  // 광주에서 연 2D도 중심이 서울 조각에 닿으면 같은 목록을 받는다.
  const inSeoul = () => {
    const renderer = map.renderer();
    return renderer?.wide ? (renderer.cityAt(renderer.looking()) ?? (home ? 'seoul' : 'gwangju')) === 'seoul' : home;
  };
  const allowed = () => ready() && inSeoul() && found.events.length + found.places.length > 0;
  const districtOf = (entry, index = atlasDirectory) => index?.districts?.[entry.id] ?? entry.district;
  const inDistrict = (list, district) => district ? list.filter(entry => districtOf(entry) === district) : list;
  const pointOf = entry => entry.at && map.point(...entry.at);
  function selectable(kind) {
    const district = pickerForDistrict?.value;
    return kind === 'event' ? eventsForView(inDistrict(found.events, district), koreanDay(), district) : inDistrict(found.places, district);
  }

  function row({ entry, at }) {
    const button = make('button', 'stop'), icon = make('span', 'node'), on = chosen?.entry === entry;
    button.type = 'button'; button.setAttribute('aria-pressed', String(on)); icon.setAttribute('aria-hidden', 'true');
    button.append(icon, written(document.createElement('span'), label => {
      const lines = entry.start ? [[spanText(entry, language()), entry.hours, feeText(entry.fee, say)], [inTongue(entry.place)]]
        : [[inTongue(entry.hours)], [inTongue(entry.closed) && (/연중\s*무휴/u.test(entry.closed.ko) ? inTongue(entry.closed) : say('쉬는 날: {DAYS}', { DAYS: inTongue(entry.closed) }))]];
      label.replaceChildren(nameOf(entry), ...lines.map(line => line.filter(Boolean).join(' · ')).filter(Boolean).map(line => Object.assign(document.createElement('small'), { textContent: line })));
    }));
    button.addEventListener('click', () => open(entry, at));
    if (!on) return [button];
    const trigger = text('button', 'near-link', () => say('원문 안내'));
    trigger.type = 'button';
    const preload = () => {
      getReader().then(module => { if (module?.inApp(location)) getDirectory(); });
    };
    trigger.addEventListener('focus', preload, { once: true });
    trigger.addEventListener('pointerdown', preload, { once: true });
    trigger.addEventListener('click', async () => {
      const module = await getReader();
      if (!module) return;
      const places = module.inApp(location) ? await getDirectory() : undefined;
      if (!trigger.isConnected || chosen?.entry !== entry) return;
      module.showSource({
        id: entry.id, district: districtOf(entry, places), lang: language(), origin: places?.origin,
        title: nameOf(entry), original: sourceLink(entry, language()),
        details: [...button.querySelectorAll('small')].map(line => line.textContent),
      }, trigger);
    });
    return [button, trigger];
  }
  function draw() {
    const district = pickerForDistrict?.value;
    const here = map.looking(), kept = list => chosen && list.includes(chosen.entry) ? chosen : undefined;
    const near = list => {
      if (district) return list.map(entry => ({ entry, at: pointOf(entry) }));
      const shown = nearby(list, here, map.point), on = kept(list);
      if (on?.at && !shown.some(({ entry }) => entry === on.entry)) shown.unshift(on);
      return shown;
    };
    const events = near(selectable('event'));
    const places = near(selectable('place'));
    const now = [...events, ...places].map(({ entry }) => entry.id).join() + '/' + chosen?.entry.id + '/' + district;
    if (now === drawn) return;
    drawn = now;
    if (pickerForDistrict) {
      head.textContent = districtText('events', '지금 이 근처 행사');
      more.textContent = districtText('places', '이 근처 가 볼 곳');
      none.textContent = districtText('none', '이 근처에서 열리는 행사가 없습니다.');
    }
    rows.replaceChildren(...events.flatMap(row)); none.hidden = events.length > 0;
    spots.replaceChildren(...places.flatMap(row)); more.hidden = !places.length;
  }
  /** 보고 있는 자리에 맞는 마크를 세운다. 자리가 300m 넘게 옮겨졌거나 고른 것·언어·날·구역의 장소가 바뀌었을 때만 다시 고른다. 코스를 보는 동안에는 내린다. */
  function stand() {
    const board = map.signs(), here = map.looking(), taken = map.stops(), day = koreanDay(), quiet = map.touring();
    const district = pickerForDistrict?.value;
    const now = [board, taken, quiet, language(), day, chosen?.entry, district], still = middle && Math.hypot(here[0] - middle[0], here[1] - middle[1]) < 300;
    if (!board || still && now.every((value, i) => value === stood[i])) return;
    stood = now; middle = here;
    if (body.hasAttribute('data-places-open')) draw();
    const events = inDistrict(found.events, district), places = inDistrict(found.places, district);
    board.set(quiet ? [] : marksAround({ events, places, taken, middle: here, point: map.point, day, chosen: chosen?.entry.id, district }).map(({ id, tone, at, entries, on }) => ({
      id, tone, on, point: at, icon: drawings[entries[0].kind] ?? drawings[tone === 'event' ? 'event' : 'sight'], count: entries.length, name: nameOf(entries[0]),
      press() { open(entries[0], at); map.reveal(); shown(); },
    })));
  }
  function shown() {
    const row = box.querySelector('[aria-pressed=true]');
    if (!row) return;
    // 고른 줄과 원문 안내가 한 화면에 다 들어가지 않으면 단추를 먼저 보인다.
    row.scrollIntoView({ block: 'nearest' });
    row.nextElementSibling?.scrollIntoView({ block: 'nearest' });
  }
  function choose(entry, at, keepView) {
    chosen = { entry, at };
    attached = map.signs();
    if (at) map.show({ id: markOf(entry), title: nameOf(entry), point: at, named: () => nameOf(entry) }, keepView);
  }
  // 행사 링크를 연 뒤 다른 장소를 골랐으면 공유·새로고침 때 옛 행사로 돌아가지 않는다.
  function replaceEvent(id, coords) {
    const query = new URLSearchParams(location.search);
    if (!query.has('event') || query.get('event') === id || query.has('battle') || query.has('operation')) return;
    query.delete('event');
    if (id) query.set('event', id);
    const at = coords();
    if (at) query.set('at', at.map(value => value.toFixed(6)).join(','));
    else query.delete('at');
    history.replaceState(history.state, '', '?' + query + location.hash);
  }
  function open(entry, at = pointOf(entry)) {
    if (!allowed()) return;
    pending = undefined;
    choose(entry, at, false);
    replaceEvent(entry.start && at ? entry.id : undefined, () => entry.at);
    draw(); stand(); shown();
    if (at) settle();
    else settling.abort();
  }
  /** 고른 마크가 목록 뒤에 서지 않게 한다. */
  function settle() {
    settling.abort(); settling = new AbortController();
    const center = ({ left, right, top, bottom }) => [(left + right) / 2, (top + bottom) / 2], panel = box.closest('aside'), frame = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    placeBeside({ view: map.view, restore: map.restore, drawn: frame, pause: () => new Promise(done => setTimeout(done, 600)), signal: settling.signal,
      seen() { const pin = host.querySelector('.sign.on:not([hidden])'); return pin && center(boxOf(pin.firstElementChild)); },
      wanted: () => clearSpot(boxOf(host), body.hasAttribute('data-places-open') && panel ? boxOf(panel) : undefined) });
  }
  function load() {
    if (requested) return;
    requested = true;
    const arrived = book().arrived;
    const receive = (answer, index) => {
      atlasDirectory = index;
      found = index ? { ...answer, events: withListOnly(answer.events, index.events), places: withListOnly(answer.places, index.places) } : answer;
      look();
    };
    if (pickerForDistrict) Promise.all([arrived, getDirectory()]).then(([answer, index]) => receive(answer, index));
    else arrived.then(receive);
  }
  /** 주소에는 한 번만 쓸 식별자만 넣는다. 좌표와 제목은 방금 받은 자료를 따른다. */
  function pin() {
    const entry = chosen?.entry;
    if (!entry) return pending;
    const district = pickerForDistrict?.value;
    return district ? { kind: entry.start ? 'event' : 'place', id: entry.id, district } : { kind: entry.start ? 'event' : 'place', id: entry.id };
  }
  function look() {
    if (!ready()) { access.hidden = box.hidden = true; return; }
    if (!inSeoul()) {
      if (stood[0] || chosen) {
        leave();
        map.signs()?.set([]);
        stood = []; middle = undefined;
      }
      access.hidden = box.hidden = true;
      return;
    }
    access.hidden = false;
    load();
    if (!found.events.length && !found.places.length) return;
    const back = box.hidden;
    box.hidden = false;
    const event = asked && found.events.find(({ id }) => id === asked);
    asked = undefined;
    if (pending || chosen && attached !== map.signs()) {
      const target = pin();
      if (target?.district && pickerForDistrict && Array.from(pickerForDistrict.options ?? pickerForDistrict.children ?? []).some(option => option.value === target.district)) {
        pickerForDistrict.value = target.district;
      }
      const list = selectable(target.kind);
      const entry = list.find(item => item.id === target.id);
      pending = chosen = undefined;
      if (entry && (entry.at || pickerForDistrict?.value)) choose(entry, pointOf(entry), true);
    } else if (event) open(event);
    if (body.hasAttribute('data-places-open')) { draw(); if (back) shown(); }
    stand();
  }
  function pause() { settling.abort(); attached = undefined; }
  /** 지도에 손대지 않고 고른 것을 잊는다. */
  function leave() { pause(); chosen = pending = asked = undefined; }
  function drop(place) {
    if (place) replaceEvent(undefined, () => {
      if (place.point && !place.live && !place.done && !place.unnamed && place.id !== 'mission') return map.coords(place.point);
    });
    if (chosen || pending || asked) { leave(); look(); }
  }

  const watch = new MutationObserver(look);
  watch.observe(body, { attributes: true, attributeFilter: ['data-boot', 'data-battle', 'data-places-open'] });
  watch.observe(host, { attributes: true, attributeFilter: ['data-mode'] });
  if (home) load();
  return {
    look, drop, leave, pause, pin,
    resume(selected) { pending = selected; asked = undefined; },
    /** 뒤에 세워 둔 지도의 타이머는 현재 화면을 갱신하지 않는다. */
    follow(signal, rendered) {
      const timer = setInterval(() => {
        if (map.renderer() !== rendered || !ready()) return;
        if (access.hidden === inSeoul()) look();
        else if (!box.hidden) stand();
      }, 500);
      signal.addEventListener('abort', () => clearInterval(timer), { once: true });
    },
  };
}
