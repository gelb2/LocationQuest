// 정본: [지도의 서울 행사](../../../../design/UI-CANON.md#지도의-서울-행사)
import { language, relabel, say, written } from '../../shared/copy/index.js';
import { boxOf } from '../../../../game-mode/src/landscape.js';
import { koreanDay, openEvents } from '../../shared/seoul-events.js';
import { clearSpot, placeBeside } from './beside.js';
import { ahead, feeText, nearby, spanText } from './list.js';
import { drawings, markOf, marksAround } from './marks.js';

const make = (tag, className) => Object.assign(document.createElement(tag), { className });
const inTongue = text => typeof text === 'string' ? text : text?.[language()] ?? text?.ko;
const nameOf = entry => inTongue(entry.title ?? entry.name);

/**
 * 서울의 행사와 가 볼 곳을 지도에 마크로 세우고, 장소 판의 장소 목록 아래에 가까운 차례로 싣는다. 지도는 넘겨받은 함수로만 움직인다. 첫 화면은 막 안에서 목록을 받아 둔다.
 * `leave()` 는 구역·지도·모드를 바꾸거나 코스를 열기 앞서, `drop()` 은 다른 장소를 골랐을 때, `look()` 은 그 일이 끝난 뒤에, `follow(신호)` 는 조각 지도가 섰을 때 부른다.
 */
export function mountEvents({ after, host, map }) {
  const body = document.body, box = make('section', 'near-events'), rows = make('div', 'stops'), spots = make('div', 'stops');
  const text = (tag, className, fill) => written(make(tag, className), at => { at.textContent = fill(); });
  const head = text('h3', '', () => say('지금 이 근처 행사')), more = text('h3', '', () => say('이 근처 가 볼 곳'));
  const none = text('p', 'near-none', () => say('이 근처에서 열리는 행사가 없습니다.'));
  const all = written(make('a', 'near-all'), at => { at.textContent = say('서울 25개 구 행사와 가 볼 곳'); at.href = `/${language()}/seoul`; });
  let settling = new AbortController(), found = { events: [], places: [] }, chosen, asked = new URLSearchParams(location.search).get('event'), drawn = '', stood = [], middle;
  // 이번에 못 받아 지난번 파일로 열었을 때만 그 파일을 받은 날을 적는다.
  const dated = text('p', 'near-dated', () => found.old ? say('{DAY} 자료', { DAY: spanText({ start: found.received, end: found.received }, language()) }) : '');
  box.hidden = dated.hidden = true; box.append(head, dated, rows, none, more, spots, all); after.after(box);
  const allowed = () => found.events.length + found.places.length > 0 && host.dataset.mode === '3d' && !body.hasAttribute('data-boot') && !body.hasAttribute('data-battle') && map.ready();

  function row({ entry, at }) {
    const button = make('button', 'stop'), icon = make('span', 'node'), on = chosen?.entry === entry;
    button.type = 'button'; button.setAttribute('aria-pressed', String(on)); icon.setAttribute('aria-hidden', 'true');
    button.append(icon, written(document.createElement('span'), label => {
      const lines = entry.start ? [[spanText(entry, language()), entry.hours, feeText(entry.fee, say)], [inTongue(entry.place)]]
        : [[inTongue(entry.hours)], [inTongue(entry.closed) && (/연중\s*무휴/u.test(entry.closed.ko) ? inTongue(entry.closed) : say('쉬는 날: {DAYS}', { DAYS: inTongue(entry.closed) }))]];
      label.replaceChildren(nameOf(entry), ...lines.map(line => line.filter(Boolean).join(' · ')).filter(Boolean).map(line => Object.assign(document.createElement('small'), { textContent: line })));
    }));
    button.addEventListener('click', () => open(entry, at));
    // 전통시장처럼 누리집이 없는 곳에는 안내 단추를 달지 않는다.
    if (!on || !entry.link) return [button];
    const link = written(make('a', 'near-link'), label => { label.textContent = say(entry.start ? '주최 쪽 안내' : '장소 안내'); label.href = inTongue(entry.link); });
    link.target = '_blank'; link.rel = 'noopener nofollow';
    return [button, link];
  }
  function draw() {
    const here = map.looking(), kept = list => chosen && list.includes(chosen.entry) ? chosen : undefined;
    const near = list => { const shown = nearby(list, here, map.point), on = kept(list); if (on && !shown.some(({ entry }) => entry === on.entry)) shown.unshift(on); return shown; };
    const events = near(ahead(found.events, koreanDay())), places = near(found.places);
    const now = [...events, ...places].map(({ entry }) => entry.id).join() + '/' + chosen?.entry.id;
    if (now === drawn) return;
    drawn = now;
    rows.replaceChildren(...events.flatMap(row)); none.hidden = events.length > 0;
    spots.replaceChildren(...places.flatMap(row)); more.hidden = !places.length;
  }
  /** 보고 있는 자리에 맞는 마크를 세운다. 자리가 300m 넘게 옮겨졌거나 고른 것·언어·날·구역의 장소가 바뀌었을 때만 다시 고른다. 코스를 보는 동안에는 내린다. */
  function stand() {
    if (!allowed()) return;
    const board = map.signs(), here = map.looking(), taken = map.stops(), day = koreanDay(), quiet = map.touring();
    const now = [board, taken, quiet, language(), day, chosen?.entry], still = middle && Math.hypot(here[0] - middle[0], here[1] - middle[1]) < 300;
    if (!board || still && now.every((value, i) => value === stood[i])) return;
    stood = now; middle = here;
    board.set(quiet ? [] : marksAround({ ...found, taken, middle: here, point: map.point, day, chosen: chosen?.entry.id }).map(({ id, tone, at, entries, on }) => ({
      id, tone, on, point: at, icon: drawings[entries[0].kind] ?? drawings[tone === 'event' ? 'event' : 'sight'], count: entries.length, name: nameOf(entries[0]),
      press() { open(entries[0], at); map.reveal(); shown(); },
    })));
  }
  const shown = () => box.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' });
  function open(entry, at = map.point(...entry.at)) {
    if (!allowed()) return;
    chosen = { entry, at };
    map.show({ id: markOf(entry), title: nameOf(entry), point: at, named: () => nameOf(entry) });
    draw(); stand(); shown(); settle();
  }
  /** 고른 마크가 목록 뒤에 서지 않게 한다. */
  function settle() {
    settling.abort(); settling = new AbortController();
    const center = ({ left, right, top, bottom }) => [(left + right) / 2, (top + bottom) / 2], panel = box.closest('aside'), frame = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    placeBeside({ view: map.view, restore: map.restore, drawn: frame, pause: () => new Promise(done => setTimeout(done, 600)), signal: settling.signal,
      seen() { const pin = host.querySelector('.sign.on:not([hidden])'); return pin && center(boxOf(pin.firstElementChild)); },
      wanted: () => clearSpot(boxOf(host), body.hasAttribute('data-places-open') && panel ? boxOf(panel) : undefined) });
  }
  function look() {
    const on = allowed(), back = box.hidden;
    box.hidden = !on;
    if (!on) return;
    const event = asked && found.events.find(({ id }) => id === asked);
    asked = undefined;
    if (event) open(event); else if (body.hasAttribute('data-places-open')) { draw(); if (back) shown(); }
    stand();
  }
  /** 지도에 손대지 않고 고른 것을 잊는다. */
  function leave() { settling.abort(); chosen = undefined; }
  function drop() { if (chosen) { leave(); look(); } }

  const watch = new MutationObserver(look);
  watch.observe(body, { attributes: true, attributeFilter: ['data-boot', 'data-battle', 'data-places-open'] });
  watch.observe(host, { attributes: true, attributeFilter: ['data-mode'] });
  openEvents().arrived.then(answer => {
    found = answer;
    relabel(box); dated.hidden = !found.old;
    look();
  });
  return {
    look, drop, leave,
    /** 사람이 지도를 옮기는 것을 0.5초마다 따라간다. */
    follow(signal) { const timer = setInterval(stand, 500); signal.addEventListener('abort', () => clearInterval(timer), { once: true }); },
  };
}
