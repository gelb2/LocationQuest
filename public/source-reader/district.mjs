// 정본: ../../WEB-ARCHITECTURE-CANON.md#행사와-명소의-원문
import { detailLabel, showSource } from './reader.mjs';

const lang = document.documentElement.lang;
const district = location.pathname.split('/')[3];
const canonical = document.querySelector('link[rel=canonical]')?.href;
const origin = canonical ? new URL(canonical).origin : location.origin;

function areaOf(row) {
  if (district && !row.classList.contains('near')) return district;
  const path = row.querySelector('.what a[href^="/' + lang + '/seoul/"]')?.pathname;
  return path?.split('/')[3];
}

function show(row, name, opener) {
  const details = [];
  for (const part of row.querySelectorAll('.when, .what, dt')) {
    const leaf = part.cloneNode(true);
    for (const navigation of leaf.querySelectorAll('a')) navigation.remove();
    const text = [...leaf.childNodes].map(node => node.textContent.trim()).join(' ')
      .replace(/(?:\s*·\s*)+$/u, '').trim();
    if (text) details.push(part.matches('dt') ? text + ' · ' + part.nextElementSibling.textContent.trim() : text);
  }
  showSource({
    lang, origin, district: areaOf(row), id: row.classList.contains('near') ? row.id.slice(5) : row.id,
    title: name.querySelector('a')?.textContent ?? name.firstChild?.textContent,
    original: name.querySelector('a')?.getAttribute('href'),
    details,
  }, opener);
}

const actions = new Map();
const style = document.createElement('link');
style.rel = 'stylesheet';
style.href = '/source-reader/reader.css';
document.head.append(style);
for (const row of document.querySelectorAll('li.event[id], li.place[id]')) {
  const name = row.querySelector('.name');
  if (!name) continue;
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'district-source-action';
  trigger.textContent = detailLabel(lang);
  name.after(trigger);
  const open = opener => show(row, name, opener);
  trigger.addEventListener('click', () => open(trigger));
  const title = name.querySelector('a');
  title?.addEventListener('click', event => {
    if (event.button !== 0 || event.ctrlKey || event.shiftKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    open(title);
  });
  actions.set(row.id, () => open(trigger));
}

// 공유 주소를 처음 열거나 브라우저에서 항목 주소로 이동하면 같은 줄을 연다.
function openHash() {
  let id;
  try { id = decodeURIComponent(location.hash.slice(1)); }
  catch { return; }
  actions.get(id)?.();
}
addEventListener('hashchange', openHash);
openHash();
