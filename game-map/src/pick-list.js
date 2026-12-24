// 정본: [고르기](../../design/UI-CANON.md#고르기)
// 브라우저의 선택 줄 대신 쓰는 펼침 목록. 단추에 고른 이름이 보이고, 누르면 그 아래에 목록이 열린다.

let made = 0;
/**
 * `items` 는 [값, 글, 언어] 의 줄이다. 다른 값을 고르면 `change(값)` 을 부른다.
 * `call` 로 다른 글을 보이는 동안이나 `again` 을 켠 목록에서는 고른 줄을 다시 골라도 부른다.
 * 돌려주는 요소에 `value`, `items`, `call(글)`(고른 이름 대신 보일 글), `open(켜기)`, `key(사건)` 이 있다.
 */
export function pickList({ className = '', label, items = [], value, change, again = false }) {
  const root = document.createElement('div'), now = document.createElement('button'), name = document.createElement('span'), list = document.createElement('div');
  const id = 'pick-list-' + ++made;
  let rows = [], chosen = -1, marked = -1, shown = false, called = false, scope;
  root.className = 'pick-list ' + className;
  now.type = 'button'; now.className = 'pick-now';
  now.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9.5 6 6 6-6"/></svg>';
  now.prepend(name);
  list.className = 'pick-rows'; list.id = id; list.hidden = true;
  for (const [key, text] of Object.entries({ role: 'combobox', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'aria-controls': id })) now.setAttribute(key, text);
  list.setAttribute('role', 'listbox');
  for (const element of [now, list]) element.setAttribute('aria-label', label);
  root.append(now, list);

  function mark(index) {
    if (index < 0 || index >= rows.length) return;
    rows[marked]?.removeAttribute('data-marked');
    marked = index;
    rows[marked].setAttribute('data-marked', '');
    now.setAttribute('aria-activedescendant', rows[marked].id);
    // 펼친 목록 안에서만 민다.
    const row = rows[marked], low = row.offsetTop, high = low + row.offsetHeight;
    if (low < list.scrollTop) list.scrollTop = low;
    else if (high > list.scrollTop + list.clientHeight) list.scrollTop = high - list.clientHeight;
  }
  function settle(next) {
    called = false;
    chosen = items.findIndex(([each]) => String(each) === String(next));
    rows.forEach((row, i) => row.setAttribute('aria-selected', String(i === chosen)));
    name.textContent = items[chosen]?.[1] ?? '';
  }
  function open(on) {
    if (on === shown) return;
    shown = on;
    list.hidden = !on;
    now.setAttribute('aria-expanded', String(on));
    root.toggleAttribute('data-open', on);
    scope?.abort();
    scope = undefined;
    if (!on) {
      rows[marked]?.removeAttribute('data-marked');
      marked = -1;
      now.removeAttribute('aria-activedescendant');
      return;
    }
    mark(Math.max(0, chosen));
    // 연 동안에만 밖의 누름과 키를 듣는다. 창 안의 키는 dialog 의 닫기보다 먼저 받는다.
    scope = new AbortController();
    const { signal } = scope;
    addEventListener('pointerdown', event => { if (!root.contains(event.target)) open(false); }, { capture: true, signal });
    addEventListener('blur', () => open(false), { signal });
    addEventListener('keydown', event => { if (key(event)) event.stopImmediatePropagation(); }, { capture: true, signal });
  }
  function pick(index) {
    const value = items[index]?.[0], changed = again || called || index !== chosen;
    open(false);
    if (!changed || value === undefined) return;
    settle(value);
    change(value);
  }
  const moves = { ArrowDown: () => marked + 1, ArrowUp: () => marked - 1, Home: () => 0, End: () => rows.length - 1,
    PageDown: () => Math.min(rows.length - 1, marked + 6), PageUp: () => Math.max(0, marked - 6) };
  /** 목록이 쓰는 키면 참이다. */
  function key(event) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return false;
    const { code } = event, enter = code === 'Enter' || code === 'NumpadEnter' || code === 'Space';
    if (!shown) {
      if (event.target !== now || !(enter || code === 'ArrowDown' || code === 'ArrowUp')) return false;
      open(true);
    } else if (code === 'Escape') open(false);
    else if (code === 'Tab') { open(false); return false; }
    else if (enter) pick(marked);
    else if (moves[code]) mark(moves[code]());
    else if (event.key?.length === 1) {
      // 첫 글자로 다음 줄을 찾는다.
      const letter = event.key.toLowerCase();
      for (let i = 1; i <= rows.length; i++) {
        const at = (marked + i) % rows.length;
        if (items[at][1].toLowerCase().startsWith(letter)) { mark(at); break; }
      }
    } else return false;
    event.preventDefault();
    return true;
  }
  now.addEventListener('keydown', event => { if (key(event)) event.stopPropagation(); });
  // 열린 목록의 키는 위의 창 전체 듣기가 먼저 받는다. 단추의 누름은 손가락과 마우스만 온다.
  now.addEventListener('click', () => open(!shown));
  list.addEventListener('click', event => { const row = event.target.closest('[role=option]'); if (row) pick(rows.indexOf(row)); });
  list.addEventListener('pointermove', event => { if (event.pointerType === 'mouse') { const row = event.target.closest('[role=option]'); if (row) mark(rows.indexOf(row)); } });

  Object.defineProperties(root, {
    value: { get: () => items[chosen]?.[0], set: settle },
    items: {
      get: () => items,
      set(next) {
        const kept = items[chosen]?.[0];
        items = next;
        marked = -1;
        rows = items.map(([, text, lang], i) => {
          const row = document.createElement('div');
          row.id = id + '-' + i; row.textContent = text;
          if (lang) row.lang = lang;
          row.setAttribute('role', 'option');
          return row;
        });
        list.replaceChildren(...rows);
        settle(kept);
      },
    },
  });
  root.call = text => { called = true; if (name.textContent !== text) name.textContent = text; };
  root.open = open;
  root.key = key;
  root.focus = options => now.focus(options);
  root.items = items;
  settle(value);
  return root;
}
