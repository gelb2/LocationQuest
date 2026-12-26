// 정본: [지도의 서울 행사](../../../../design/UI-CANON.md#지도의-서울-행사)
import { language, say, written } from '../../shared/copy/index.js';
import { boxOf } from '../../../../game-mode/src/landscape.js';
import { clearSpot, placeBeside } from './beside.js';
import { feeText, koreanDay, nearby, readEvents, spanText } from './list.js';

const make = (tag, className) => Object.assign(document.createElement(tag), { className });

/**
 * 장소 판의 장소 목록 아래에 가까운 서울 행사를 싣는다. 지도는 넘겨받은 함수로만 움직인다. 목록은 지도를 열 때 한 번 받는다.
 * `pick(번호)` 는 표식을 눌렀을 때, `leave()` 는 구역·지도·모드를 바꾸거나 코스를 열기 앞서, `drop()` 은 다른 장소를 골랐을 때, `look()` 은 그 일이 끝난 뒤에 부른다.
 */
export function mountEvents({ after, host, map }) {
  const body = document.body, box = make('section', 'near-events'), rows = make('div', 'stops');
  const head = written(document.createElement('h3'), at => { at.textContent = say('지금 이 근처 행사'); });
  const none = written(make('p', 'near-none'), at => { at.textContent = say('이 근처에서 열리는 행사가 없습니다.'); });
  const all = written(make('a', 'near-all'), at => { at.textContent = say('서울 25개 구 행사와 가 볼 곳'); at.href = `/${language()}/seoul`; });
  box.hidden = true; box.append(head, rows, none, all); after.after(box);
  let settling = new AbortController(), events = [], chosen, asked = new URLSearchParams(location.search).get('event'), drawn = '';
  const allowed = () => events.length > 0 && host.dataset.mode === '3d' && !body.hasAttribute('data-boot') && !body.hasAttribute('data-battle') && map.ready();

  function row({ event, at }) {
    const button = make('button', 'stop'), icon = make('span', 'node'), on = chosen?.event === event;
    button.type = 'button'; button.setAttribute('aria-pressed', String(on)); icon.setAttribute('aria-hidden', 'true');
    button.append(icon, written(document.createElement('span'), label => {
      const small = document.createElement('small');
      small.textContent = [spanText(event, language()), event.hours, feeText(event.fee, say)].filter(Boolean).join(' · ');
      label.replaceChildren(event.title[language()], small);
      if (event.place) { const where = document.createElement('small'); where.textContent = event.place[language()]; label.append(where); }
    }));
    button.addEventListener('click', () => open(event, at));
    if (!on) return [button];
    const link = written(make('a', 'near-link'), label => { label.textContent = say('주최 쪽 안내'); });
    link.href = event.link; link.target = '_blank'; link.rel = 'noopener nofollow';
    return [button, link];
  }
  function draw() {
    const near = nearby(events, map.looking(), map.point, koreanDay());
    if (chosen && !near.some(({ event }) => event === chosen.event)) near.unshift(chosen);
    const now = near.map(({ event }) => event.id).join() + '/' + chosen?.event.id;
    if (now === drawn) return;
    drawn = now;
    rows.replaceChildren(...near.flatMap(row)); none.hidden = near.length > 0;
  }
  function open(event, at = map.point(...event.at)) {
    if (!allowed()) return;
    const place = { id: 'event', title: event.title.ko, point: at, named: () => event.title[language()] };
    chosen = { event, at }; chosen.index = map.show(place);
    draw(); settle();
  }
  /** 고른 표식이 목록 뒤에 서지 않게 한다. */
  function settle() {
    settling.abort(); settling = new AbortController();
    const middle = ({ left, right, top, bottom }) => [(left + right) / 2, (top + bottom) / 2], panel = box.closest('aside'), frame = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    placeBeside({ view: map.view, restore: map.restore, drawn: frame, pause: () => new Promise(done => setTimeout(done, 600)), signal: settling.signal,
      seen() { const pin = host.querySelector('.real-marker.chosen:not([hidden])'); return pin && middle(boxOf(pin)); },
      wanted: () => clearSpot(boxOf(host), body.hasAttribute('data-places-open') && panel ? boxOf(panel) : undefined) });
  }
  function look() {
    const on = allowed();
    box.hidden = !on;
    if (!on) return;
    const event = asked && events.find(({ id }) => id === asked);
    asked = undefined;
    if (event) open(event); else if (body.hasAttribute('data-places-open')) draw();
  }
  function drop() { settling.abort(); if (chosen) { chosen = undefined; if (allowed()) { map.back(); draw(); } } }

  const watch = new MutationObserver(look);
  watch.observe(body, { attributes: true, attributeFilter: ['data-boot', 'data-battle', 'data-places-open'] });
  watch.observe(host, { attributes: true, attributeFilter: ['data-mode'] });
  readEvents().then(found => { events = found; look(); });
  return {
    look, drop,
    pick(index) { return Boolean(chosen) && index === chosen.index; },
    /** 지도에 손대지 않고 고른 행사를 잊는다. */
    leave() { settling.abort(); chosen = undefined; },
  };
}
