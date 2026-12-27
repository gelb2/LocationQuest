import { zeroDay } from './zero-day.js';
import { talkBubble } from './talk-bubble.js';
import { tickerPages, tickerRows } from './talk.js';
import { boxOf } from '../../../../game-mode/src/landscape.js';
import { language, say } from '../../shared/copy/index.js';
import { argosCopy } from '../copy/argos.js';
import { tickerLetters } from '../copy/ticker.js';
import { bindRest, bindWords, joiner } from '../../shared/copy/bind.js';
import { givenNames } from '../../shared/copy/given-names.js';
import '../../pick-list.css';
import { pickList } from '../../pick-list.js';
import './hud.css';

const byId = id => document.getElementById(id);
const node = (tag, content) => {
  const element = document.createElement(tag);
  if (content) element.textContent = content;
  return element;
};
/** 언어를 바꾸면 다시 적는 요소. */
const label = (tag, text) => {
  const element = node(tag, say(text));
  element.dataset.say = text;
  return element;
};
const describe = (element, text) => { element.dataset.sayLabel = text; element.setAttribute('aria-label', say(text)); };

/** 로그·무전·말풍선의 글자를 로딩 중에 한 번 그려 글꼴을 불러온다. 첫 기록이 뜨는 프레임에 한글 글꼴을 찾지 않게 한다. */
function primeGlyphs(copy) {
  // 전투 HUD 는 로딩 동안 숨겨져 있어 본문에 붙인다.
  if (!document.body || byId('argos-glyphs')) return;
  const letters = [...new Set(JSON.stringify(copy) + joiner)].join(''), sheet = node('div');
  sheet.id = 'argos-glyphs';
  sheet.setAttribute('aria-hidden', 'true');
  for (const face of ['log', 'ticker', 'talk', 'title']) {
    const line = node('p', letters);
    line.className = face;
    sheet.append(line);
  }
  document.body.append(sheet);
  // 두 번 그려진 뒤 감춘다.
  requestAnimationFrame(() => requestAnimationFrame(() => { sheet.hidden = true; }));
}

/** 티커와 폭과 글꼴이 같은 보이지 않는 칸에 글을 펴고, 네 줄을 넘으면 나눈 장을 `split` 에 건넨다. 티커가 뜰 때 한 번만 잰다.
 * 크기를 바로 물으면 그 자리에서 화면 배치를 다시 계산하므로, 같은 프레임의 배치가 끝나고 그리기 전에 불리는 관찰자에서 잰다.
 * 칸은 티커보다 얕은 자리에 있어야 관찰자 안에서 티커의 글을 바꿔도 그 프레임에 말풍선의 관찰자까지 이어서 불린다. */
function tickerRoom() {
  const room = node('div'), words = document.createTextNode('');
  room.id = 'battle-ticker-room';
  room.setAttribute('aria-hidden', 'true');
  room.append(words);
  byId('battle-hud').append(room);
  let text = '', split;
  const observer = new ResizeObserver(() => {
    const cut = split;
    split = undefined;
    if (!cut) return;
    const line = parseFloat(getComputedStyle(room).lineHeight), { top, height } = boxOf(room);
    if (Math.round(height / line) <= tickerRows) return;
    const range = document.createRange();
    const pages = tickerPages(text, i => {
      // 낱말을 묶은 이음 글자만큼 뒤에 있다.
      const at = bindWords(text.slice(0, i + 1)).length - 1;
      range.setStart(words, at);
      range.setEnd(words, at + 1);
      const box = boxOf(range);
      return Math.floor(((box.top + box.bottom) / 2 - top) / line);
    });
    if (pages.length > 1) cut(pages);
  });
  return {
    lay(whole, then) {
      text = whole;
      split = then;
      words.data = bindWords(whole);
      // 크기가 그대로여도 다시 불리게 한다.
      observer.unobserve(room);
      observer.observe(room);
    },
    forget() { split = undefined; },
    dispose() { observer.disconnect(); },
  };
}

export function argosHud(onRadio) {
  primeGlyphs([argosCopy(), tickerLetters(), givenNames(language())]);
  const log = byId('battle-log'), ticker = byId('battle-ticker');
  const channel = node('div'), words = node('div');
  // 아직 치지 않은 글도 보이지 않게 두어 티커의 줄과 높이가 처음부터 끝까지 같다.
  const said = document.createTextNode(''), rest = node('span');
  rest.style.visibility = 'hidden';
  words.append(said, rest);
  ticker.append(channel, words);
  ticker.hidden = true;

  const notice = byId('battle-unread');
  const inside = node('div'), spare = Array.from({ length: 18 }, () => node('div'));
  const combatRows = [];
  let row, typing, aired = '', filled = false;
  log.append(inside);
  // 말풍선의 관찰자보다 먼저 만들어, 나눈 첫 장의 높이를 말풍선이 잰다.
  const room = tickerRoom(), bubble = talkBubble();
  return {
    talkOpen: bubble.open, talkText: bubble.text, talkClose: bubble.close, talkSignal: bubble.signal, follow: bubble.follow, talkBox: bubble.box,
    dispose() { room.dispose(); bubble.dispose(); },
    logOpen() { inside.classList.remove('fading'); },
    /** `write` 는 이 줄을 지금 언어로 적는다. */
    logLine(combat, write) {
      if (!filled) log.toggleAttribute('data-filled', filled = true);
      row = combat && combatRows.length === 3 ? combatRows.shift() : spare.pop() ?? inside.firstChild;
      const previous = combatRows.indexOf(row);
      if (previous >= 0) combatRows.splice(previous, 1);
      if (combat) combatRows.push(row);
      row.toggleAttribute('data-combat', Boolean(combat));
      inside.append(row);
      row.retell = write;
      typing = row;
    },
    // 한 글자마다 부른다. 줄의 글자 노드를 새로 만들지 않고 글만 바꾼다.
    logText(text) { if (row.firstChild) row.firstChild.data = text; else row.textContent = text; },
    logClose() { typing = undefined; inside.classList.add('fading'); },
    /** 찍어 둔 줄을 바꾼 언어로 다시 적는다. 찍는 중인 줄은 로그가 이어 찍는다. */
    retell() {
      for (const each of inside.children) if (each !== typing) each.textContent = each.retell?.() ?? each.textContent;
    },
    /** 네 줄을 넘는 글이면 같은 프레임에 `split` 을 나눈 장들로 부른다. */
    radioOpen(text, whole = '', split) {
      channel.textContent = bindWords(text); said.textContent = aired = ''; rest.textContent = bindWords(whole); ticker.hidden = false; onRadio(true);
      if (split) room.lay(whole, pages => { aired = ''; split(pages); });
    },
    /** `text` 까지 보인다. `after` 는 아직 치지 않은 글이다. */
    radioText(text, effect, after = '') {
      if (aired !== text) { said.textContent = bindWords(aired = text); rest.textContent = bindRest(text, after); }
      if (ticker.dataset.effect !== effect) ticker.dataset.effect = effect;
    },
    radioClose() { room.forget(); ticker.hidden = true; onRadio(false); },
    /** 열어 보지 않은 새 문건이 있다. */
    // 멈춤 단추와 열람 기록 칸의 점은 battle-hud 의 data-unread 를 보고 CSS 가 켠다. 새 문건이 오거나 다 보았을 때만 바뀐다.
    unread(any) { if (notice.hidden === any) notice.hidden = !any; byId('battle-hud').toggleAttribute('data-unread', any); },
  };
}

export function mountArchive(argos, history, signal, autoDrive) {
  const archive = node('section');
  const top = node('header'), title = label('h2', '아르고스 폭주 — 제로데이 접근 기록');
  const closeButton = node('button', '×'), scroll = node('div'), page = node('div');
  const picker = pickList({ className: 'argos-chapter', label: say('장'), change: value => show(Number(value), 0) });
  for (const part of picker.children) describe(part, '장');
  archive.id = 'argos-archive';
  archive.dataset.tongue = '';
  archive.setAttribute('aria-labelledby', 'argos-archive-title');
  title.id = 'argos-archive-title';
  describe(closeButton, '닫기');
  scroll.className = 'argos-page';
  scroll.tabIndex = 0;
  archive.hidden = true;
  // 사용자 원문이다.
  const preface = label('p', '아르고스 시스템 폭주 제로데이 당일 접근이 기록된 내역: 누군가가 쓴 단편소설로 보이나 작성자는 미상이다.');
  preface.className = 'argos-preface';
  const menu = node('div'), tabs = new Map();
  menu.className = 'argos-sections';
  const empty = { news: '아직 수신한 뉴스가 없습니다.', radio: '아직 수신한 무전이 없습니다.', log: '아직 작전 기록이 없습니다.', talk: '아직 읽은 대화가 없습니다.' };
  const labels = { book: '제로데이', news: '뉴스', radio: '전투 무전', log: '작전 로그', talk: '사용자·시스템' };
  for (const [kind, text] of Object.entries(labels)) {
    const button = label('button', text);
    button.dataset.section = kind;
    button.addEventListener('click', () => section(kind));
    tabs.set(kind, button);
    menu.append(button);
  }
  top.append(title, closeButton, menu, preface, picker);
  scroll.append(page);
  archive.append(top, scroll);
  byId('battle-hud').append(archive);
  signal.addEventListener('abort', () => { byId('battle-hud')?.removeAttribute('data-archive'); archive.remove(); }, { once: true });

  let current, lastFocus, active, tongue, tall = 0;
  function fill() {
    const { unreadChapters, unreadNews } = argos.state;
    // 열어 보지 않은 장과 갈래에는 점을 찍는다.
    const opened = zeroDay().flatMap(({ title }, i) => argos.state.chapters.has(i + 1) ? [[i + 1, unreadChapters.has(i + 1) ? '● ' + title : title]] : []);
    if (opened.length !== picker.items.length || opened.some(([, title], i) => title !== picker.items[i][1])) picker.items = opened;
    picker.value = current ?? argos.state.reading.chapter;
    for (const element of [tabs.get('book'), picker]) element.toggleAttribute('data-unread', unreadChapters.size > 0);
    tabs.get('news').toggleAttribute('data-unread', unreadNews);
  }
  function show(chapter, offset) {
    current = chapter;
    picker.value = chapter;
    page.textContent = zeroDay()[chapter - 1].text;
    // 언어를 바꾸면 글의 길이가 달라진다. 읽던 데가 글의 같은 자리에 오게 옮긴다.
    if (tongue !== undefined && tongue !== language() && tall) offset = Math.round(offset * scroll.scrollHeight / tall);
    tongue = language();
    scroll.scrollTop = offset;
    tall = scroll.scrollHeight;
    argos.read(chapter, offset);
    argos.unread.seen(chapter);
    fill();
  }
  const remember = () => {
    if (!archive.hidden && active === 'book') argos.read(current, Math.round(scroll.scrollTop));
  };
  function section(kind) {
    remember();
    active = kind;
    for (const [id, button] of tabs) button.setAttribute('aria-pressed', String(id === kind));
    picker.hidden = preface.hidden = kind !== 'book';
    scroll.dataset.section = kind;
    picker.open(false);
    if (!picker.hidden) {
      show(argos.state.reading.chapter, argos.state.reading.offset);
      return;
    }
    const rows = history.latest(kind);
    const items = rows.map(text => {
      const block = node('div');
      const [first, ...rest] = text.split('\n');
      if (!first.startsWith('>')) block.append(node('strong', first), rest.join('\n'));
      else block.textContent = text;
      return block;
    });
    page.replaceChildren(...items);
    if (!items.length) page.textContent = say(empty[kind]);
    if (kind === 'news') { argos.unread.seen('news'); fill(); }
    scroll.scrollTop = 0;
  }
  function open() {
    if (!archive.hidden) return;
    lastFocus = document.activeElement;
    fill();
    archive.hidden = false;
    byId('battle-hud').setAttribute('data-archive', '');
    autoDrive(true);
    section('book');
    scroll.focus({ preventScroll: true });
  }
  function close() {
    if (archive.hidden) return;
    remember();
    active = undefined;
    picker.open(false);
    archive.hidden = true;
    byId('battle-hud').removeAttribute('data-archive');
    autoDrive(false);
    lastFocus?.focus({ preventScroll: true });
  }
  closeButton.addEventListener('click', close);
  scroll.addEventListener('scroll', remember, { passive: true });
  addEventListener('lq:language', () => { if (!archive.hidden) section(active); }, { signal });
  addEventListener('keydown', event => {
    if (archive.hidden || event.altKey || event.metaKey || event.ctrlKey || event.isComposing) return;
    event.stopImmediatePropagation();
    if (picker.key(event)) return;
    if (event.code === 'Escape' || event.code === 'KeyH') {
      event.preventDefault();
      if (!event.repeat) close();
    }
  }, { capture: true, signal });
  return { open, close, unlock() { if (!archive.hidden) fill(); } };
}
