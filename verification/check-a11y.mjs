// 참가자 화면을 화면 낭독기와 키보드로 쓸 수 있는지 Playwright Chromium과 WebKit(iPhone 15 설정)으로 잰다: 버튼·링크·입력의 접근성 이름, 제목 순서,
// Tab 순서와 초점 표시, 글자 대비(본문 4.5:1, 큰 글자 3:1), 누를 수 있는 크기(44px). 정본: [화면 검수](../design/UI-CANON.md#움직임과-화면-검수)
// node verification/check-a11y.mjs <origin> <run> <issue> [webkit]   LOCATIONQUEST_TEST_SECRET가 시험 로그인을 연다. 화면을 읽기만 한다.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { devices, webkit } from 'playwright-core';
import { newSiteContext, launchBrowser } from './browser.mjs';

const NAMED = new Set(['button', 'link', 'textbox', 'searchbox', 'combobox', 'checkbox', 'radio', 'switch', 'slider', 'spinbutton', 'menuitem', 'tab', 'listbox', 'image', 'img']);

/** Chromium's own accessibility tree (CDP): headings and controls without a name. */
async function chromiumTree(page) {
  const cdp = await page.context().newCDPSession(page);
  const { nodes } = await cdp.send('Accessibility.getFullAXTree');
  const unnamed = [], headings = [];
  for (const node of nodes) {
    if (node.ignored) continue;
    const role = node.role?.value, name = (node.name?.value ?? '').trim();
    if (role === 'heading') headings.push({ level: node.properties?.find(item => item.name === 'level')?.value.value, name: name.slice(0, 40) });
    if (NAMED.has(role) && !name && node.backendDOMNodeId) {
      const { object } = await cdp.send('DOM.resolveNode', { backendNodeId: node.backendDOMNodeId }).catch(() => ({}));
      const html = object && (await cdp.send('Runtime.callFunctionOn', { objectId: object.objectId, functionDeclaration: 'function () { return this.outerHTML.slice(0, 120) }', returnByValue: true })).result.value;
      unnamed.push({ role, html });
    }
  }
  await cdp.detach();
  return { unnamed, headings };
}

/** Other engines have no CDP: Playwright's aria snapshot, computed in the page from that engine's DOM and styles. */
async function snapshotTree(page) {
  const unnamed = [], headings = [];
  const walk = nodes => nodes?.forEach(node => {
    if (typeof node !== 'object' || !node) return;
    const name = (node.name ?? '').trim();
    if (node.role === 'heading') headings.push({ level: node.level, name: name.slice(0, 40) });
    if (NAMED.has(node.role) && !name) unnamed.push({ role: node.role, html: JSON.stringify(node).slice(0, 120) });
    walk(node.children);
  });
  walk(await page.ariaSnapshotJSON());
  return { unnamed, headings };
}

/** Everything measured on the page as it is now. Marks focusable elements with data-a11y; reading only otherwise. */
export async function measure(page) {
  const engine = page.context().browser()?.browserType().name() ?? 'chromium';
  const { unnamed, headings } = engine === 'chromium' ? await chromiumTree(page) : await snapshotTree(page);
  const skips = headings.flatMap((item, i) => i && item.level > headings[i - 1].level + 1 ? [`${headings[i - 1].level}→${item.level} ${item.name}`] : []);

  const found = await page.evaluate(() => {
    const text = el => (el.innerText ?? el.textContent ?? '').replace(/\s+/gu, ' ').trim();
    // A closed <details> keeps its content laid out but not rendered, which checkVisibility sees.
    const shown = el => { const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1 && el.checkVisibility({ visibilityProperty: true }) && !el.closest('[inert]'); };
    document.activeElement?.blur();
    const rgb = value => { const m = value.match(/[\d.]+/gu)?.map(Number) ?? [0, 0, 0, 0]; return [...m.slice(0, 3), m.length > 3 ? m[3] : 1]; };
    const over = (top, under) => top.slice(0, 3).map((v, i) => v * top[3] + under[i] * (1 - top[3]));
    const lum = c => 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
    function f(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }
    const ratio = (a, b) => { const [h, l] = [lum(a), lum(b)].sort((x, y) => y - x); return Math.round((h + 0.05) / (l + 0.05) * 100) / 100; };
    /** The colour behind an element, or null when a picture or gradient is behind it. */
    function behind(el) {
      const layers = [];
      for (let up = el; up; up = up.parentElement) {
        const s = getComputedStyle(up);
        if (s.backgroundImage !== 'none') return null;
        const b = rgb(s.backgroundColor);
        if (b[3] > 0) layers.push(b);
        if (b[3] >= 0.99) break;
      }
      return layers.reduceRight((under, layer) => over(layer, under), [255, 255, 255]);
    }

    window.__a11y = { behind, ratio, rgb };

    // Text contrast, each element with its own text once. Disabled controls are exempt (WCAG 1.4.3).
    const low = [], picture = [], seen = new Set();
    for (const el of document.querySelectorAll('body *')) {
      if (!shown(el) || el.closest(':disabled, .skip') || ![...el.childNodes].some(node => node.nodeType === 3 && node.textContent.trim())) continue;
      const s = getComputedStyle(el), bg = behind(el);
      const key = text(el).slice(0, 30) + s.color + bg;
      if (seen.has(key)) continue;
      seen.add(key);
      if (!bg) { picture.push(text(el).slice(0, 30)); continue; }
      let alpha = rgb(s.color)[3];
      for (let up = el; up && getComputedStyle(up).backgroundColor === 'rgba(0, 0, 0, 0)'; up = up.parentElement) alpha *= Number(getComputedStyle(up).opacity);
      const fg = over([...rgb(s.color).slice(0, 3), alpha], bg), size = parseFloat(s.fontSize), large = size >= 24 || size >= 18.66 && Number(s.fontWeight) >= 700;
      // A mark without letters or digits (✓, ◆) is a graphic: 3:1 (WCAG 1.4.11).
      const value = ratio(fg, bg), need = large || !/[\p{L}\p{N}]/u.test(text(el)) ? 3 : 4.5;
      if (value < need) low.push({ text: text(el).slice(0, 40), ratio: value, need, color: s.color, bg: 'rgb(' + bg.map(Math.round).join(', ') + ')' });
    }

    // Tap size: the area that a press actually reaches, measured through the centre. Links inside a sentence are exempt (WCAG 2.5.8).
    const interactive = [...document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [tabindex]:not([tabindex="-1"])')]
      .filter(el => shown(el) && !el.closest('[aria-hidden=true], .skip'));
    const small = [];
    for (const el of interactive) {
      const target = el.matches('input[type=radio], input[type=checkbox]') ? el.closest('label') ?? el : el;
      const inline = el.tagName === 'A' && getComputedStyle(el).display === 'inline' && text(el.parentElement).length > text(el).length + 2;
      let r = target.getBoundingClientRect();
      if (inline || r.width >= 44 && r.height >= 44) continue;
      target.scrollIntoView({ block: 'center', inline: 'center' });
      r = target.getBoundingClientRect();
      const hits = (x, y) => { const at = document.elementFromPoint(x, y); return !!at && (target.contains(at) || at.contains(target) && at.closest('label') === target); };
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2, run = (dx, dy) => { let n = 0; while (n < 80 && hits(cx + dx * (n + 1), cy + dy * (n + 1))) n++; return n; };
      const w = run(-1, 0) + run(1, 0) + 1, h = run(0, -1) + run(0, 1) + 1;
      if (w < 44 || h < 44) small.push({ name: (el.getAttribute('aria-label') || text(el) || el.tagName).slice(0, 40), w, h, box: [Math.round(r.width), Math.round(r.height)] });
    }
    window.scrollTo(0, 0);

    // What Tab should reach, with each element's look before it has focus.
    const look = el => { const s = getComputedStyle(el); return [s.outlineStyle, s.outlineWidth, s.outlineColor, s.boxShadow, s.backgroundColor, s.borderColor, s.color, s.textDecorationLine].join('|'); };
    const tabbable = [...document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, summary, [tabindex]')]
      .filter(el => el.tabIndex >= 0 && !el.disabled && shown(el) && !el.closest('.skip'));
    tabbable.forEach((el, i) => { el.dataset.a11y = String(i); el.dataset.a11yLook = look(el); });
    // Tab reaches one radio of a group; the arrow keys move inside it.
    const group = el => el.type === 'radio' && el.name ? 'radio:' + el.name : el.dataset.a11y;
    return { low, picture, small, positive: document.querySelectorAll('[tabindex]:not([tabindex="-1"]):not([tabindex="0"])').length,
      tabbable: tabbable.map(el => ({ group: group(el), name: (el.getAttribute('aria-label') || text(el) || el.value || el.tagName).slice(0, 30) })),
      camera: !!document.querySelector('.shooting'),
      title: document.title, lang: document.documentElement.lang, over: document.documentElement.scrollWidth - innerWidth };
  });

  // Tab from the top of the page until focus leaves it or comes round again.
  await page.evaluate(() => { window.scrollTo(0, 0); document.body.tabIndex = -1; document.body.focus(); document.body.removeAttribute('tabindex'); });
  // WebKit's Tab reaches only text fields and <summary>, as Safari does until "Press Tab to highlight each item" is on; Option-Tab reaches every control.
  const order = [], tab = engine === 'webkit' ? 'Alt+Tab' : 'Tab';
  for (let step = 0; step < 120; step++) {
    await page.keyboard.press(tab);
    const item = await page.evaluate(reveal => {
      const el = document.activeElement;
      if (!el || el === document.body || el === document.documentElement) return null;
      // Playwright's WebKit (iPhone and desktop settings alike) does not scroll a text field that gets focus from the keyboard, even on a bare
      // page with nothing else; buttons and links it does. Bring the field into view as Safari and Chromium do, then judge it.
      if (reveal && el.matches('input, textarea, select')) el.scrollIntoView({ block: 'nearest' });
      const s = getComputedStyle(el), r = el.getBoundingClientRect();
      const changed = el.dataset.a11yLook === undefined || el.dataset.a11yLook !== [s.outlineStyle, s.outlineWidth, s.outlineColor, s.boxShadow, s.backgroundColor, s.borderColor, s.color, s.textDecorationLine].join('|');
      const x = Math.min(Math.max(r.left + r.width / 2, 1), innerWidth - 1), y = Math.min(Math.max(r.top + Math.min(r.height / 2, 20), 1), innerHeight - 1);
      const at = document.elementFromPoint(x, y), { behind, ratio, rgb } = window.__a11y;
      // An outline must stand out by 3:1 (WCAG 1.4.11) from what is under it. Read under the middle of the ring on each side in view;
      // it passes when at least half of those sides do. WebKit hit-tests whole pixels, so a point half a pixel inside the ring reads the box next to it.
      const d = parseFloat(s.outlineOffset) + parseFloat(s.outlineWidth) * 0.5, middle = [r.left + r.width / 2, r.top + r.height / 2];
      const sides = s.outlineStyle === 'none' || !(parseFloat(s.outlineWidth) > 0) ? [] : [[r.left - d, middle[1]], [r.right + d, middle[1]], [middle[0], r.top - d], [middle[0], r.bottom + d]]
        .filter(([px, py]) => px >= 0 && py >= 0 && px < innerWidth && py < innerHeight)
        .map(([px, py]) => document.elementsFromPoint(px, py).find(node => node !== el && !el.contains(node)))
        .map(node => node && behind(node)).filter(Boolean).map(bg => ratio(rgb(s.outlineColor), bg)).sort((a, b) => b - a);
      const outline = sides.length ? sides[Math.floor((sides.length - 1) / 2)] : null;
      return { i: el.type === 'radio' && el.name ? 'radio:' + el.name : el.dataset.a11y ?? null, name: (el.getAttribute('aria-label') || el.innerText || el.value || el.tagName).replace(/\s+/gu, ' ').trim().slice(0, 30),
        skip: el.matches('.skip'), seen: r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && !el.closest('[aria-hidden=true]'),
        covered: !!at && !el.contains(at) && !at.contains(el), unchanged: !changed, outline,
        top: Math.round(r.top + scrollY), left: Math.round(r.left) };
    }, engine === 'webkit');
    if (!item || order.length && order[0].i === item.i && order[0].name === item.name) break;
    order.push(item);
  }
  const reached = new Set(order.map(item => item.i));
  const back = order.flatMap((item, n) => n && item.top < order[n - 1].top - 30 && !order[n - 1].skip ? [`${order[n - 1].name} → ${item.name}`] : []);
  return {
    engine, path: new URL(page.url()).pathname, camera: found.camera, title: found.title, lang: found.lang, over: found.over, h1: headings.filter(item => item.level === 1).length,
    headings: headings.map(item => item.level + ' ' + item.name), skips, unnamed, low: found.low, picture: found.picture, small: found.small, positive: found.positive,
    tab: { count: order.length, missing: found.tabbable.filter(item => !reached.has(item.group)).map(item => item.name), noRing: order.filter(item => item.unchanged).map(item => item.name),
      hidden: order.filter(item => !item.seen).map(item => item.name), faint: order.filter(item => item.outline !== null && item.outline < 3).map(item => `${item.name} ${item.outline}:1`), covered: order.filter(item => item.covered).map(item => item.name), back },
  };
}

/** Problems on one measured screen, as sentences. Empty when it passes. */
export function problems(result) {
  return [
    result.lang !== 'ko' && '문서 언어가 ko가 아닙니다',
    !result.title && '제목이 없습니다',
    result.over > 0 && `가로로 ${result.over}px 넘칩니다`,
    // The camera covers the page, its title included, and reads as the region 카메라 (UI-CANON.md 카메라).
    result.h1 !== (result.camera ? 0 : 1) && `h1이 ${result.h1}개입니다`,
    ...result.skips.map(item => '제목 단계를 건너뜁니다 ' + item),
    ...result.unnamed.map(item => `이름 없는 ${item.role} ${item.html}`),
    ...result.low.map(item => `대비 ${item.ratio}:1 < ${item.need}:1 「${item.text}」 ${item.color} / ${item.bg}`),
    ...result.small.map(item => `누르는 영역 ${item.w}×${item.h} 「${item.name}」`),
    result.positive > 0 && `양수 tabindex ${result.positive}개`,
    ...result.tab.missing.map(item => 'Tab이 닿지 않습니다 ' + item),
    ...result.tab.noRing.map(item => '초점 표시가 없습니다 ' + item),
    ...result.tab.hidden.map(item => '초점이 보이지 않는 곳에 갑니다 ' + item),
    ...result.tab.faint.map(item => '초점 테두리 대비가 3:1보다 낮습니다 ' + item),
    ...result.tab.covered.map(item => '초점 받은 요소가 가려집니다 ' + item),
    // On a phone the page is one column, so Tab going back up means it no longer follows what is on screen (WCAG 2.4.3).
    ...result.tab.back.map(item => 'Tab이 화면 위로 되돌아갑니다 ' + item),
  ].filter(Boolean);
}

async function main() {
  const [origin, run, issue, engine = 'chromium'] = process.argv.slice(2);
  assert.ok(origin && run && issue && ['chromium', 'webkit'].includes(engine), 'node verification/check-a11y.mjs <origin> <run> <issue> [webkit]');
  const browser = engine === 'webkit' ? await webkit.launch({ headless: true }) : await launchBrowser({ headless: true });
  const screen = engine === 'webkit' ? devices['iPhone 15'] : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 };
  try {
    const failed = [], counted = [];
    for (const signedIn of [false, true]) {
      const context = await newSiteContext(browser, origin, screen);
      if (signedIn) await context.request.post(origin + '/api/local-session', { headers: { Origin: origin, Authorization: 'Bearer ' + process.env.LOCATIONQUEST_TEST_SECRET } });
      const page = await context.newPage();
      const paths = signedIn ? ['/', '/runs/' + run, '/quests/' + issue, '/ranking', '/account', '/account/ai', '/account/data'] : ['/', '/ranking', '/account', '/account/ai'];
      for (const path of paths) {
        await page.goto(origin + path, { waitUntil: 'networkidle' });
        const result = await measure(page);
        counted.push(result.tab.count);
        failed.push(...problems(result).map(item => `${signedIn ? '참가자' : '처음 온 사람'} ${path}: ${item}`));
      }
      await context.close();
    }
    assert.deepEqual(failed, []);
    console.log(`${engine === 'webkit' ? 'WebKit(iPhone 15 설정)' : 'Chromium(390px)'}의 참가자 화면 ${counted.length}개에서 이름 없는 버튼·링크·입력, 건너뛴 제목 단계, 기준보다 낮은 글자 대비, 44px보다 작은 누르는 영역이 없고 `
      + `${engine === 'webkit' ? 'Option-Tab' : 'Tab'} ${counted.reduce((a, b) => a + b, 0)}번이 화면 위에서 아래 순서로 모든 버튼·링크에 보이는 초점 표시와 함께 닿습니다.`);
  } finally {
    await browser.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
