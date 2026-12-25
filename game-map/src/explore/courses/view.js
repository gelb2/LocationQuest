// 정본: [서울 관광코스 화면](../../../../design/UI-CANON.md#서울-관광코스-화면)
import { courses, factsText } from './catalog.js';
import { number, placeName, say } from '../../shared/copy/index.js';
import './courses.css';

/** 언어를 바꾸면 `relabel` 이 다시 적는 글과 이름. */
const worded = (node, text) => { node.dataset.say = text; node.textContent = say(text); return node; };
const named = (node, text) => { node.dataset.sayLabel = text; node.setAttribute('aria-label', say(text)); return node; };

const icons = { before: 'm15 5-7 7 7 7', after: 'm9 5 7 7-7 7', end: 'M6 6l12 12M18 6 6 18' };

function make(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}
function button(className, text, press) {
  const node = make('button', className, text);
  node.type = 'button';
  node.addEventListener('click', press);
  return node;
}
function picture(name, label, press) {
  const node = button('tour-' + name, '', press);
  named(node, label);
  node.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
  return node;
}

/** 단추, 목록 판, 진행 줄. 누른 일은 `session` 에 넘기고 보일 값은 `draw` 로 받는다. */
export function makeView({ stage, session, closePlaces }) {
  const root = make('div', 'tour'), panel = make('section', 'tour-panel'), title = make('h2', ''), rows = make('ol', 'tour-rows'), source = make('p', 'tour-source');
  const key = worded(button('tour-key', '', event => open(true, event.detail === 0)), '관광코스');
  const close = picture('end', '닫기', event => open(false, event.detail === 0));
  const all = worded(button('tour-all', '', () => { listed = undefined; fill(); rows.scrollTop = 0; }), '다른 코스');
  const row = make('div', 'tour-row'), place = button('tour-now', '', event => { listed = session.now()?.course; open(true, event.detail === 0); });
  const before = picture('before', '이전 장소', () => session.step(-1)), after = picture('after', '다음 장소', () => session.step(1)), end = picture('end', '코스 끝내기', () => { session.end(); key.focus({ preventScroll: true }); });
  let listed;

  root.hidden = true;
  panel.id = 'tour-panel'; panel.hidden = true; named(panel, '관광코스');
  for (const opener of [key, place]) { opener.setAttribute('aria-controls', panel.id); opener.setAttribute('aria-expanded', 'false'); }
  row.setAttribute('role', 'group'); named(row, '코스 진행'); row.hidden = true;
  place.setAttribute('aria-live', 'polite');
  const head = make('header', '');
  head.append(title, all, close);
  panel.append(head, rows, source);
  row.append(before, place, after, end);
  root.append(key, row, panel);
  stage.append(root);

  function line(name, note, current, press) {
    const item = make('li', ''), pick = button('', '', press);
    pick.append(make('strong', '', name));
    if (note) pick.append(make('small', '', note));
    if (current) pick.setAttribute('aria-current', 'true');
    item.append(pick);
    return item;
  }
  function fill() {
    const now = session.now();
    title.textContent = say(listed?.title ?? '관광코스');
    all.hidden = !listed;
    rows.replaceChildren(...listed
      ? listed.stops.map((stop, index) => line(`${index + 1}. ${placeName(stop.name)}`, stop.metres && say('앞 장소에서 {METRES}m', { METRES: number(stop.metres) }), now?.stop === index, () => { open(false); session.go(index); }))
      : courses.map(course => line(say(course.title), [course.intro && say(course.intro), factsText(course)].filter(Boolean).join(' · '), now?.course === course, () => { open(false); session.open(course.id); })));
    source.textContent = listed ? say(listed.reordered ? '장소: {BY} 전국길관광정보표준데이터 {DATE}' : '장소 순서: {BY} 전국길관광정보표준데이터 {DATE}', { BY: placeName(listed.by), DATE: listed.date }) : say('장소 순서: 전국길관광정보표준데이터');
  }
  function open(on, focus = false) {
    if (on) { closePlaces(); fill(); }
    else listed = undefined;
    panel.hidden = !on;
    for (const opener of [key, place]) opener.setAttribute('aria-expanded', String(on));
    if (on) panel.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
    if (focus) (on ? close : row.hidden ? key : place).focus({ preventScroll: true });
  }
  document.addEventListener('keydown', event => {
    if (event.code !== 'Escape' || panel.hidden) return;
    event.preventDefault();
    open(false, panel.contains(document.activeElement));
  });
  const draw = () => {
    const now = session.now();
    stage.toggleAttribute('data-tour', Boolean(now));
    key.hidden = Boolean(now); row.hidden = !now;
    if (!now) return;
    const { course, stop } = now;
    place.textContent = `${stop + 1}/${course.stops.length} ${placeName(course.stops[stop].name)}`;
    before.disabled = stop === 0; after.disabled = stop === course.stops.length - 1;
  };
  addEventListener('lq:language', () => {
    if (!panel.hidden) fill();
    if (session.now()) draw();
  });
  return {
    close: () => { if (!panel.hidden) open(false); },
    show(on) { root.hidden = !on; if (!on) open(false); },
    draw,
  };
}
