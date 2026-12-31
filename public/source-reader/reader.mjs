// 정본: ../../design/UI-CANON.md#원문-안내-화면
import { sourceHistory } from './history.mjs';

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
  const existing = document.querySelector('link[href="' + href + '"]');
  if (existing?.sheet) return Promise.resolve();
  const style = existing ?? make('link');
  if (!existing) {
    style.rel = 'stylesheet';
    style.href = href;
    document.head.append(style);
  }
  return new Promise(resolve => {
    let done = false;
    const finish = () => { if (!done) { done = true; clearTimeout(limit); resolve(); } };
    const limit = setTimeout(finish, 1500);
    style.addEventListener('load', finish, { once: true });
    style.addEventListener('error', finish, { once: true });
  });
}

let active;

export function showSource(item, opener) {
  if (active?.open) return;
  const lang = /^(ko|en|ja|de)$/u.test(item.lang) ? item.lang : 'en';
  const [label, close, original, external, back, forward, share, copy, copied, loading, failed, line, newTab] = words[lang] ?? words.en;
  const app = inApp(location), address = originalURL(item.original);
  const publicLink = itemURL(item.origin ?? (app ? undefined : location.origin), item);
  const selection = publicLink?.href ?? address?.href;
  const key = { id: item.id, district: item.district, lang, token: Date.now().toString(36) + Math.random().toString(36).slice(2) };
  const native = app && Boolean(publicLink);
  const apple = native && /Macintosh|iPad|iPhone/u.test(navigator.userAgent);
  const embed = apple && address?.protocol === 'https:';

  const styleReady = installStyle();
  const panel = make('dialog'), header = make('header'), title = make('h2', item.title), body = make('section');
  const info = make('div'), primary = make('div'), preview = make('div'), footer = make('footer');
  const actions = make('div'), tools = make('div'), feedback = make('p');
  const selectable = make('input');
  let timer, observer, online = false, changedRect = '';
  active = panel;
  panel.className = 'lq-source-reader';
  panel.lang = lang;
  title.id = 'lq-source-title';
  panel.setAttribute('aria-labelledby', title.id);
  if (!item.title) title.textContent = label;
  info.className = 'source-details';
  primary.className = 'source-open-row';
  preview.className = 'source-preview';
  actions.className = 'source-actions';
  tools.className = 'source-nav';
  feedback.className = 'source-status';
  feedback.setAttribute('role', 'status');
  feedback.setAttribute('aria-live', 'polite');
  selectable.className = 'source-copy-field';
  preview.hidden = selectable.hidden = true;
  tools.hidden = true;
  selectable.type = 'url';
  selectable.readOnly = true;
  selectable.setAttribute('aria-label', copy);
  selectable.value = selection ?? '';
  for (const text of item.details ?? []) if (text) info.append(make('p', text));
  const closePanel = () => panel.close();
  const dismissReader = app ? closePanel : sourceHistory()(key.token, closePanel);
  const dismiss = button(close, dismissReader);
  dismiss.className = 'source-dismiss';
  dismiss.autofocus = true;
  header.append(dismiss, title);
  body.append(info, preview);
  footer.append(tools, actions, selectable, feedback);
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
    feedback.textContent = '';
    if (native && (await send('copy'))?.ok) { feedback.textContent = copied; return; }
    try {
      await navigator.clipboard.writeText(selection);
      feedback.textContent = copied;
    } catch { showCopy(); }
  }

  async function shareLink() {
    feedback.textContent = '';
    if (apple) {
      if (!(await send('share'))?.ok) showCopy();
      return;
    }
    try { await navigator.share({ title: item.title, url: selection }); }
    catch (error) { if (error.name !== 'AbortError') showCopy(); }
  }

  async function openExternal() {
    feedback.textContent = '';
    if (!(await send('external'))?.ok) feedback.textContent = failed;
  }

  function fallback() {
    info.hidden = false;
    if (open) open.hidden = false;
    tools.hidden = true;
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
    const fullW = Math.max(1, innerWidth), fullH = Math.max(1, innerHeight);
    // 앱의 원문 창은 웹 화면 위에 그린다. 본문 바깥을 덮으면 아래 도구를 누를 수 없다.
    const box = preview.getBoundingClientRect(), area = body.getBoundingClientRect();
    const left = Math.max(0, Math.min(fullW, Math.max(area.left, box.left)));
    const top = Math.max(0, Math.min(fullH, Math.max(area.top, box.top)));
    const right = Math.max(left, Math.min(fullW, area.right, box.right));
    const bottom = Math.max(top, Math.min(fullH, area.bottom, box.bottom));
    return [left, top, right - left, bottom - top, fullW, fullH];
  }

  async function read() {
    if (online) return;
    online = info.hidden = true;
    if (open) open.hidden = true;
    tools.hidden = preview.hidden = prev.hidden = next.hidden = false;
    prev.disabled = next.disabled = true;
    feedback.textContent = loading;
    await styleReady;
    if (!panel.open || !online) return;
    let frame = rect();
    if ((frame[2] < 12 || frame[3] < 12) && typeof requestAnimationFrame === 'function') {
      await new Promise(resolve => requestAnimationFrame(resolve));
      if (!panel.open || !online) return;
      frame = rect();
    }
    if (frame[2] < 12 || frame[3] < 12) { fallback(); return; }
    changedRect = frame.join();
    const result = await send('open', { frame });
    if (!panel.open) { void send('close'); return; }
    setState(result);
    if (!online) return;
    observer = new ResizeObserver(() => {
      const nextFrame = rect();
      if (nextFrame[2] < 12 || nextFrame[3] < 12) return;
      const joined = nextFrame.join();
      if (joined === changedRect) return;
      changedRect = joined;
      void send('frame', { frame: nextFrame });
    });
    observer.observe(preview);
    observer.observe(body);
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
    const inlineOutside = native ? button(external, openExternal) : link(newTab, address);
    inlineOutside.className = 'source-external';
    tools.append(inlineOutside);
    if (embed) {
      open = button(original, read);
      open.className = 'source-primary';
      const directOutside = button(external, openExternal);
      directOutside.className = 'source-external';
      primary.append(open, directOutside);
    } else {
      const direct = native ? button(external, openExternal) : link(newTab, address);
      direct.className = 'source-primary';
      primary.append(direct);
    }
    info.append(primary);
  }
  if (selection) {
    if (apple || typeof navigator.share === 'function') {
      const shareBtn = button(share, shareLink);
      shareBtn.className = 'source-share';
      actions.append(shareBtn);
    }
    const copyBtn = button(copy, copyLink);
    copyBtn.className = 'source-copy';
    actions.append(copyBtn);
    const lineURL = 'https://line.me/R/share?text=' + encodeURIComponent(selection);
    if (publicLink) {
      const lineBtn = native ? button(line, async () => {
        feedback.textContent = '';
        if (!(await send('line'))?.ok) showCopy();
      }) : link(line, lineURL);
      lineBtn.className = 'source-line';
      actions.append(lineBtn);
    }
  }

  // 지도는 키보드 이벤트를 문서에서도 받는다.
  const blockKeys = event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      dismissReader();
    } else if (!panel.contains(event.target)) event.stopImmediatePropagation();
  };
  const stopKeys = event => event.stopPropagation();
  const leave = () => { if (online) void send('close'); };
  window.addEventListener('keydown', blockKeys, true);
  window.addEventListener('keyup', blockKeys, true);
  window.addEventListener('pagehide', leave, { once: true });
  panel.addEventListener('keydown', stopKeys);
  panel.addEventListener('keyup', stopKeys);
  panel.addEventListener('cancel', event => { event.preventDefault(); dismissReader(); });
  panel.addEventListener('close', () => {
    clearInterval(timer);
    observer?.disconnect();
    leave();
    online = false;
    window.removeEventListener('keydown', blockKeys, true);
    window.removeEventListener('keyup', blockKeys, true);
    window.removeEventListener('pagehide', leave);
    panel.remove();
    if (active === panel) active = null;
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  }, { once: true });
}
