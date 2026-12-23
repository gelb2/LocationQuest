import chapters from './zero-day.json' with { type: 'json' };
import { talkBubble } from './talk-bubble.js';
import { say } from '../copy/index.js';
import { argosCopy } from '../copy/argos.js';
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
  const letters = [...new Set(JSON.stringify(copy))].join(''), sheet = node('div');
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

export function argosHud(onRadio) {
  primeGlyphs(argosCopy());
  const log = byId('battle-log'), ticker = byId('battle-ticker');
  const channel = node('div'), words = node('div');
  ticker.append(channel, words);
  ticker.hidden = true;

  const inside = node('div'), spare = Array.from({ length: 18 }, () => node('div')), cursor = node('span', '_');
  const combatRows = [];
  cursor.className = 'argos-cursor';
  let row;
  log.append(inside);
  const bubble = talkBubble();
  return {
    talkOpen: bubble.open, talkText: bubble.text, talkClose: bubble.close, talkSignal: bubble.signal, follow: bubble.follow, dispose: bubble.dispose,
    logOpen() {
      if (cursor.isConnected) cursor.replaceWith('_');
      inside.classList.remove('fading');
    },
    logLine(combat) {
      row = combat && combatRows.length === 3 ? combatRows.shift() : spare.pop() ?? inside.firstChild;
      const previous = combatRows.indexOf(row);
      if (previous >= 0) combatRows.splice(previous, 1);
      if (combat) combatRows.push(row);
      row.toggleAttribute('data-combat', Boolean(combat));
      inside.append(row);
    },
    logText(text) { row.textContent = text; },
    logClose(blink) {
      if (blink) {
        const text = row.lastChild;
        text.deleteData(text.length - 1, 1);
        row.append(cursor);
      } else inside.classList.add('fading');
    },
    radioOpen(text) { channel.textContent = text; words.textContent = ''; ticker.hidden = false; onRadio(true); },
    radioText(text, effect) {
      if (words.textContent !== text) words.textContent = text;
      if (ticker.dataset.effect !== effect) ticker.dataset.effect = effect;
    },
    radioClose() { ticker.hidden = true; onRadio(false); },
  };
}

export function mountArchive(argos, history, signal, autoDrive) {
  const archive = node('section');
  const top = node('header'), title = label('h2', '아르고스 폭주 — 제로데이 접근 기록');
  const closeButton = node('button', '×'), select = node('select'), scroll = node('div'), page = node('div');
  archive.id = 'argos-archive';
  archive.dataset.tongue = '';
  archive.setAttribute('aria-labelledby', 'argos-archive-title');
  title.id = 'argos-archive-title';
  describe(closeButton, '닫기');
  describe(select, '장');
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
  top.append(title, closeButton, menu, preface, select);
  scroll.append(page);
  archive.append(top, scroll);
  byId('battle-hud').append(archive);
  const shortcut = node('button');
  shortcut.id = 'battle-records';
  describe(shortcut, '열람 기록');
  shortcut.setAttribute('aria-keyshortcuts', 'H');
  shortcut.append(node('kbd', 'H'), label('b', '기록'));
  shortcut.addEventListener('click', open);
  byId('battle-hints').append(shortcut);
  signal.addEventListener('abort', () => { archive.remove(); shortcut.remove(); }, { once: true });

  let current, lastFocus, active;
  function fill() {
    for (let i = 0; i < chapters.length; i++) {
      if (!argos.state.chapters.has(i + 1) || select.querySelector(`[value="${i + 1}"]`)) continue;
      const option = node('option', chapters[i].title);
      option.value = i + 1;
      const next = [...select.options].find(item => Number(item.value) > i + 1);
      select.insertBefore(option, next ?? null);
    }
    select.value = current ?? argos.state.reading.chapter;
  }
  function show(chapter, offset) {
    current = chapter;
    select.value = chapter;
    page.textContent = chapters[chapter - 1].text;
    scroll.scrollTop = offset;
    argos.read(chapter, offset);
  }
  const remember = () => {
    if (!archive.hidden && active === 'book') argos.read(current, Math.round(scroll.scrollTop));
  };
  function section(kind) {
    remember();
    active = kind;
    for (const [id, button] of tabs) button.setAttribute('aria-pressed', String(id === kind));
    select.hidden = preface.hidden = kind !== 'book';
    scroll.dataset.section = kind;
    if (!select.hidden) {
      show(argos.state.reading.chapter, argos.state.reading.offset);
      return;
    }
    const rows = history.latest(kind);
    const items = rows.map(text => {
      const block = node('div');
      const [first, ...rest] = text.split('\n');
      if (kind !== 'log' || first.startsWith('[')) block.append(node('strong', first), rest.join('\n'));
      else block.textContent = text;
      return block;
    });
    page.replaceChildren(...items);
    if (!items.length) page.textContent = say(empty[kind]);
    scroll.scrollTop = 0;
  }
  function open() {
    if (!archive.hidden) return;
    lastFocus = document.activeElement;
    fill();
    archive.hidden = false;
    autoDrive(true);
    section('book');
    scroll.focus({ preventScroll: true });
  }
  function close() {
    if (archive.hidden) return;
    remember();
    active = undefined;
    archive.hidden = true;
    autoDrive(false);
    lastFocus?.focus({ preventScroll: true });
  }
  closeButton.addEventListener('click', close);
  select.addEventListener('change', () => show(Number(select.value), 0));
  scroll.addEventListener('scroll', remember, { passive: true });
  addEventListener('keydown', event => {
    if (archive.hidden || event.altKey || event.metaKey || event.ctrlKey || event.isComposing) return;
    event.stopImmediatePropagation();
    if (event.code === 'Escape' || event.code === 'KeyH') {
      event.preventDefault();
      if (!event.repeat) close();
    }
  }, { capture: true, signal });
  return { open, close, unlock() { if (!archive.hidden) fill(); } };
}
