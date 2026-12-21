import chapters from './zero-day.json' with { type: 'json' };
import './hud.css';

const byId = id => document.getElementById(id);
const node = (tag, content) => {
  const element = document.createElement(tag);
  if (content) element.textContent = content;
  return element;
};

export function argosHud() {
  const log = byId('battle-log'), ticker = byId('battle-ticker');
  const channel = node('div'), words = node('div');
  ticker.append(channel, words);
  ticker.hidden = true;

  const inside = node('div'), spare = Array.from({ length: 18 }, () => node('div')), cursor = node('span', '_');
  const combatRows = [];
  cursor.className = 'argos-cursor';
  let row;
  log.append(inside);
  return {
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
    radioOpen(text) { channel.textContent = text; words.textContent = ''; ticker.hidden = false; },
    radioText(text, effect) {
      if (words.textContent !== text) words.textContent = text;
      if (ticker.dataset.effect !== effect) ticker.dataset.effect = effect;
    },
    radioClose() { ticker.hidden = true; },
  };
}

export function mountArchive(argos, command, signal, autoDrive) {
  const menu = node('div'), openButton = node('button', '열람 기록'), archive = node('section');
  const top = node('header'), title = node('h2', 'ARGOS OVERRUN — ZERO-DAY ACCESS LOG');
  const closeButton = node('button', '×'), select = node('select'), scroll = node('div'), page = node('div');
  menu.id = 'argos-escape';
  archive.id = 'argos-archive';
  archive.setAttribute('aria-labelledby', 'argos-archive-title');
  title.id = 'argos-archive-title';
  closeButton.setAttribute('aria-label', '닫기');
  select.setAttribute('aria-label', '장');
  scroll.className = 'argos-page';
  scroll.tabIndex = 0;
  menu.hidden = archive.hidden = true;
  menu.append(openButton);
  top.append(title, closeButton, select);
  scroll.append(page);
  archive.append(top, scroll);
  byId('battle-hud').append(menu, archive);
  signal.addEventListener('abort', () => { menu.remove(); archive.remove(); }, { once: true });

  let current, lastFocus;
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
  const remember = () => { if (!archive.hidden) argos.read(current, Math.round(scroll.scrollTop)); };
  function open() {
    if (!archive.hidden) return;
    lastFocus = menu.contains(document.activeElement) ? null : document.activeElement;
    fill();
    menu.hidden = true;
    archive.hidden = false;
    autoDrive(true);
    show(argos.state.reading.chapter, argos.state.reading.offset);
    scroll.focus({ preventScroll: true });
  }
  function close() {
    remember();
    archive.hidden = true;
    autoDrive(false);
    lastFocus?.focus({ preventScroll: true });
  }
  openButton.addEventListener('click', open);
  closeButton.addEventListener('click', close);
  select.addEventListener('change', () => show(Number(select.value), 0));
  scroll.addEventListener('scroll', remember, { passive: true });
  addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey || event.isComposing) return;
    if (event.code === 'Escape') {
      if (archive.hidden && command.stage) return;
      event.preventDefault(); event.stopImmediatePropagation();
      if (event.repeat) return;
      if (!archive.hidden) close();
      else {
        menu.hidden = !menu.hidden;
        if (!menu.hidden) openButton.focus();
      }
    } else if (!archive.hidden || !menu.hidden) event.stopImmediatePropagation();
  }, { capture: true, signal });
  return { open, unlock() { if (!archive.hidden) fill(); } };
}
