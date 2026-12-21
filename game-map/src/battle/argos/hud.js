import chapters from './zero-day.json' with { type: 'json' };
import './hud.css';

const byId = id => document.getElementById(id);
const node = (tag, content) => {
  const element = document.createElement(tag);
  if (content) element.textContent = content;
  return element;
};

export function argosHud(onRadio) {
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
    radioOpen(text) { channel.textContent = text; words.textContent = ''; ticker.hidden = false; onRadio(true); },
    radioText(text, effect) {
      if (words.textContent !== text) words.textContent = text;
      if (ticker.dataset.effect !== effect) ticker.dataset.effect = effect;
    },
    radioClose() { ticker.hidden = true; onRadio(false); },
  };
}

export function mountArchive(argos, signal, autoDrive) {
  const archive = node('section');
  const top = node('header'), title = node('h2', 'ARGOS OVERRUN — ZERO-DAY ACCESS LOG');
  const closeButton = node('button', '×'), select = node('select'), scroll = node('div'), page = node('div');
  archive.id = 'argos-archive';
  archive.setAttribute('aria-labelledby', 'argos-archive-title');
  title.id = 'argos-archive-title';
  closeButton.setAttribute('aria-label', '닫기');
  select.setAttribute('aria-label', '장');
  scroll.className = 'argos-page';
  scroll.tabIndex = 0;
  archive.hidden = true;
  top.append(title, closeButton, select);
  scroll.append(page);
  archive.append(top, scroll);
  byId('battle-hud').append(archive);
  signal.addEventListener('abort', () => archive.remove(), { once: true });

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
    lastFocus = document.activeElement;
    fill();
    archive.hidden = false;
    autoDrive(true);
    show(argos.state.reading.chapter, argos.state.reading.offset);
    scroll.focus({ preventScroll: true });
  }
  function close() {
    if (archive.hidden) return;
    remember();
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
    if (event.code === 'Escape') {
      event.preventDefault();
      if (!event.repeat) close();
    }
  }, { capture: true, signal });
  return { open, close, unlock() { if (!archive.hidden) fill(); } };
}
