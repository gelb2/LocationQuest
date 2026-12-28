// 정본: ../../design/UI-CANON.md#원문-안내-화면
const words = {
  ko: ['원문 안내', '닫기', '원문 열기', '브라우저에서 열기', '뒤로', '앞으로', '공유', '링크 복사', '링크를 복사했습니다.', '원문을 여는 중', '원문을 열 수 없습니다.', 'LINE으로 공유', '새 탭에서 원문 열기'],
  en: ['Source details', 'Close', 'Open original', 'Open in browser', 'Back', 'Forward', 'Share', 'Copy link', 'Link copied.', 'Opening original', 'Could not open the original.', 'Share on LINE', 'Open original in new tab'],
  ja: ['掲載情報', '閉じる', '元のページを開く', 'ブラウザーで開く', '戻る', '進む', '共有', 'リンクをコピー', 'リンクをコピーしました。', '元のページを開いています', '元のページを開けませんでした。', 'LINEで共有', '新しいタブで元のページを開く'],
  de: ['Informationen', 'Schließen', 'Original öffnen', 'Im Browser öffnen', 'Zurück', 'Vor', 'Teilen', 'Link kopieren', 'Link kopiert.', 'Original wird geladen', 'Das Original konnte nicht geöffnet werden.', 'Auf LINE teilen', 'Original in neuem Tab öffnen'],
};
export const detailLabel = lang => (words[lang] ?? words.en)[0];

export const inApp = location => location.hostname === 'tauri.localhost' || location.protocol === 'tauri:';

export function originalURL(text) {
  if (typeof text !== 'string') return null;
  try {
    const url = new URL(text);
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password &&
      !url.port && url.hostname.includes('.') && !/^(?:[\d.]+|\[.*\])$/u.test(url.hostname) &&
      !/\.(?:localhost|local|internal|home|lan)\.?$/iu.test(url.hostname)) return url;
  } catch { /* 잘못된 원문 주소 */ }
  return null;
}

export function itemURL(origin, { lang, district, id }) {
  if (!/^(ko|en|ja|de)$/u.test(lang) || !/^[a-z]+$/u.test(district ?? '') || !id) return null;
  try {
    const url = new URL('/' + lang + '/seoul/' + district, origin);
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    url.hash = encodeURIComponent(id);
    return url;
  } catch { return null; }
}

function make(tag, text) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  return element;
}

function button(title, click) {
  const control = make('button', title);
  control.type = 'button';
  control.addEventListener('click', click);
  return control;
}

function link(title, url) {
  const control = make('a', title);
  control.href = url;
  control.target = '_blank';
  control.rel = 'noopener noreferrer';
  return control;
}

function installStyle() {
  const href = '/source-reader/reader.css';
  if (document.querySelector('link[href="' + href + '"]')) return;
  const style = make('link');
  style.rel = 'stylesheet';
  style.href = href;
  document.head.append(style);
}

let active;

export function showSource(item, opener) {
  if (active?.open) return;
  const [label, close, original, external, back, forward, share, copy, copied, loading, failed, line, newTab] = words[item.lang] ?? words.en;
  const app = inApp(location), address = originalURL(item.original);
  const publicLink = itemURL(item.origin ?? (app ? undefined : location.origin), item);
  const selection = publicLink?.href ?? address?.href;
  const key = { id: item.id, district: item.district, lang: item.lang, token: Date.now().toString(36) + Math.random().toString(36).slice(2) };
  const native = app && Boolean(publicLink);
  const apple = native && /Macintosh|iPad|iPhone/u.test(navigator.userAgent);
  const embed = apple && address?.protocol === 'https:';

  installStyle();
  const panel = make('dialog'), header = make('header'), title = make('h2', item.title), body = make('section');
  const info = make('div'), preview = make('div'), footer = make('footer');
  const actions = make('div'), tools = make('div'), feedback = make('p');
  const selectable = make('input');
  let timer, observer, online = false, changedRect = '';
  active = panel;
  panel.className = 'lq-source-reader';
  title.id = 'lq-source-title';
  panel.setAttribute('aria-labelledby', title.id);
  if (!item.title) title.textContent = label;
  title.title = title.textContent;
  info.className = 'source-details';
  preview.className = 'source-preview';
  actions.className = 'source-actions';
  tools.className = 'source-nav';
  feedback.className = 'source-status';
  feedback.setAttribute('role', 'status');
  preview.hidden = selectable.hidden = true;
  tools.hidden = true;
  selectable.type = 'url';
  selectable.readOnly = true;
  selectable.setAttribute('aria-label', copy);
  selectable.value = selection ?? '';
  for (const text of item.details ?? []) if (text) info.append(make('p', text));
  const dismiss = button(close, () => panel.close());
  dismiss.className = 'source-dismiss';
  dismiss.autofocus = true;
  header.append(dismiss, title);
  body.append(info, preview);
  actions.append(tools);
  footer.append(actions, selectable, feedback);
  panel.append(header, body, footer);
  document.body.append(panel);
  panel.showModal();

  async function send(op, extra) {
    try {
      const response = await fetch('/__source-reader', {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8', 'X-LQ-Source-Reader': '1' },
        body: JSON.stringify({ ...key, op, ...extra }),
      });
      return response.ok ? await response.json() : null;
    } catch { return null; }
  }

  function showCopy() {
    selectable.hidden = false;
    selectable.focus();
    selectable.select();
  }

  async function copyLink() {
    if (native && (await send('copy'))?.ok) { feedback.textContent = copied; return; }
    try {
      await navigator.clipboard.writeText(selection);
      feedback.textContent = copied;
    } catch { showCopy(); }
  }

  async function shareLink() {
    if (apple) {
      if (!(await send('share'))?.ok) showCopy();
      return;
    }
    try { await navigator.share({ title: item.title, url: selection }); }
    catch (error) { if (error.name !== 'AbortError') showCopy(); }
  }

  function fallback() {
    info.hidden = false;
    open.hidden = false;
    tools.hidden = !address;
    prev.hidden = next.hidden = preview.hidden = true;
    clearInterval(timer);
    observer?.disconnect();
    online = false;
    void send('close');
    feedback.textContent = failed;
  }

  function setState(result) {
    if (!panel.open || !online) return;
    if (!result?.ok || result.failed) { fallback(); return; }
    prev.disabled = !result.back;
    next.disabled = !result.forward;
    feedback.textContent = result.loading ? loading : '';
  }

  function rect() {
    const { x, y, width, height } = preview.getBoundingClientRect();
    return [x, y, width, height, innerWidth, innerHeight];
  }

  async function read() {
    if (online) return;
    online = info.hidden = open.hidden = true;
    tools.hidden = preview.hidden = prev.hidden = next.hidden = false;
    prev.disabled = next.disabled = true;
    feedback.textContent = loading;
    const frame = rect();
    changedRect = frame.join();
    const result = await send('open', { frame });
    if (!panel.open) { void send('close'); return; }
    setState(result);
    if (!online) return;
    observer = new ResizeObserver(() => {
      const frame = rect();
      if (frame.join() === changedRect) return;
      changedRect = frame.join();
      void send('frame', { frame });
    });
    observer.observe(preview);
    observer.observe(document.documentElement);
    let pending = false;
    timer = setInterval(async () => {
      if (pending) return;
      pending = true;
      setState(await send('state'));
      pending = false;
    }, 320);
  }

  const prev = button(back, async () => setState(await send('back')));
  const next = button(forward, async () => setState(await send('forward')));
  prev.hidden = next.hidden = true;
  tools.append(prev, next);
  let open;
  if (address) {
    const outside = native ? button(external, async () => {
      if (!(await send('external'))?.ok) feedback.textContent = failed;
    }) : link(newTab, address);
    tools.append(outside);
    if (embed) {
      open = button(original, read);
      info.append(open);
    } else {
      info.append(outside);
    }
  }
  if (selection) {
    if (apple || typeof navigator.share === 'function') actions.append(button(share, shareLink));
    actions.append(button(copy, copyLink));
    const lineURL = 'https://line.me/R/share?text=' + encodeURIComponent(selection);
    if (publicLink) actions.append(native ? button(line, async () => {
      if (!(await send('line'))?.ok) showCopy();
    }) : link(line, lineURL));
  }

  // 지도는 키보드 이벤트를 문서에서도 받는다.
  const blockKeys = event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      panel.close();
    } else if (!panel.contains(event.target)) event.stopImmediatePropagation();
  };
  const stopKeys = event => event.stopPropagation();
  const leave = () => { if (online) void send('close'); };
  const moved = event => {
    if (event.state?.lqSourceReader === key.token) return;
    event.stopImmediatePropagation();
    window.removeEventListener('popstate', moved, true);
    if (panel.open) panel.close();
  };
  if (!app) {
    try {
      history.pushState({ ...history.state, lqSourceReader: key.token }, '');
      window.addEventListener('popstate', moved, true);
    } catch { /* 키보드와 닫기 단추로 돌아간다. */ }
  }
  window.addEventListener('keydown', blockKeys, true);
  window.addEventListener('keyup', blockKeys, true);
  window.addEventListener('pagehide', leave, { once: true });
  panel.addEventListener('keydown', stopKeys);
  panel.addEventListener('keyup', stopKeys);
  panel.addEventListener('close', () => {
    clearInterval(timer);
    observer?.disconnect();
    leave();
    online = false;
    window.removeEventListener('keydown', blockKeys, true);
    window.removeEventListener('keyup', blockKeys, true);
    window.removeEventListener('pagehide', leave);
    if (history.state?.lqSourceReader === key.token) history.back();
    else window.removeEventListener('popstate', moved, true);
    panel.remove();
    if (active === panel) active = null;
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  }, { once: true });
}
