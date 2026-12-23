// 글을 투명한 그림으로 한 장씩 그린다. 말풍선·전파 칸·위 무전의 모양은 게임의 hud.css 와 같은 값을 화면 크기에 맞춰 키운 것이다.
// node game-map/tools/film/titles.mjs <촬영 폴더> <출력 폴더>
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { webkit } from 'playwright-core';
import { cuts, fps, length, titles } from './edit.js';

const [shots, out] = process.argv.slice(2).map(p => resolve(p)), W = 1920, H = 1080;
mkdirSync(out, { recursive: true });
const sheet = `<!doctype html><html lang="ko"><meta charset="utf-8"><style>
  html, body { margin: 0; background: transparent; }
  body { --ink: #dfead9; --size: 34px; --dark: #060b09e3; width: ${W}px; height: ${H}px; position: relative; overflow: hidden; word-break: keep-all; }
  .bubble { position: absolute; left: 0; top: 0; isolation: isolate; width: max-content; max-width: 1300px; box-sizing: border-box; padding: 20px 46px 42px;
    color: var(--ink); font: 500 var(--size)/1.55 ui-monospace, SFMono-Regular, Consolas, monospace; font-synthesis: none; text-shadow: 2px 2px 2px #080c0a; }
  .bubble::before { content: ''; position: absolute; inset: 0; z-index: -1; background: linear-gradient(transparent, var(--dark) 20px);
    mask-image: linear-gradient(90deg, transparent, #000 38px, #000 calc(100% - 38px), transparent);
    clip-path: polygon(0 0, 100% 0, 100% calc(100% - 25px), calc(var(--tail) + 21px) calc(100% - 25px), var(--tail) 100%, calc(var(--tail) - 21px) calc(100% - 25px), 0 calc(100% - 25px)); }
  .title { display: flex; align-items: flex-start; gap: 25px; margin-bottom: 4px; font-size: calc(var(--size) * 1.2); font-weight: 700; line-height: 1.35; }
  .title i { display: flex; gap: 6px; margin: .3em 0 0 auto; }
  .title u { width: 8px; height: .7em; border: 2px solid var(--ink); box-sizing: border-box; } .title u.read { background: var(--ink); }
  .bubble p { margin: 0; white-space: pre-line; } .bubble b { margin-right: 17px; font-weight: 700; } .rest { visibility: hidden; }
  .cursor::after { content: '_'; position: absolute; }
  .signal { position: absolute; width: 138px; height: 121px; padding: 19px 23px; box-sizing: border-box; background: radial-gradient(closest-side, var(--dark) 70%, transparent); }
  .signal svg { display: block; width: 100%; height: 100%; fill: none; stroke: #dfead940; stroke-width: 3.6; stroke-linecap: round; }
  .signal path:first-child { stroke-width: 6; } .signal .on { stroke: var(--ink); }
  .radio { position: absolute; left: 230px; right: 230px; top: 58px; text-align: center; color: #fff; font: 650 42px/1.35 system-ui, sans-serif; text-shadow: 0 2px 6px #000, 0 0 14px #000, 0 0 34px #000d; text-wrap: balance; }
  .radio small { display: block; color: #ff9c4a; font-size: 30px; margin-bottom: 6px; }
  .name { position: absolute; left: 0; right: 0; top: 872px; text-align: center; color: var(--ink); font: 700 44px/1 ui-monospace, SFMono-Regular, monospace; letter-spacing: .5em; text-indent: .5em; }
  .end { position: absolute; left: 0; right: 0; top: 352px; text-align: center; color: #8c9a92; font: 400 36px/1 ui-monospace, SFMono-Regular, monospace; }
  .end p { margin: 0 0 40px; height: 40px; } .end p:last-child { margin-top: 74px; height: 70px; color: #f4f7f1; font-size: 64px; font-weight: 700; }
</style><body></body></html>`;

const record = new Map(cuts().map(([id, first, end]) => [id, { first, end, anchor: existsSync(`${shots}/${id}.json`) ? JSON.parse(readFileSync(`${shots}/${id}.json`, 'utf8')).anchor ?? {} : {} }]));
/** 영상 n 번 장에서 말풍선 꼬리가 가리킬 자리. */
function anchorAt(n) {
  for (const { first, end, anchor } of record.values()) if (n >= first && n < end) { const near = Object.keys(anchor).map(Number).filter(k => anchor[k]).sort((a, b) => Math.abs(a - n + first) - Math.abs(b - n + first))[0]; return near === undefined ? [.5, .4] : anchor[near]; }
  return [.5, .4];
}
const safe = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;'), levels = [1, 2, 3, 4, 3, 2, 1, 0], beat = .15, pause = .2, breath = .2;
/** 글자마다 고르지 않게 찍는 차례. 줄이 바뀔 때는 게임처럼 0.2초 쉰다. */
const pick = text => { let sum = 0, k = 7; return [...text].map(letter => { k = k * 16807 % 2147483647; return sum += letter === '\n' ? breath / .024 : .4 + k / 2147483647 * 1.2; }); };

function markup(n) {
  const now = n / fps;
  let html = '';
  for (const each of titles) {
    const { from, to, kind } = each, age = now - from;
    if (now < from - 1e-6 || now >= to - 1e-6) continue;
    if (kind === 'signal') {
      const level = levels[Math.min(levels.length - 1, Math.floor(age / beat))];
      html += `<div class="signal" data-seat><svg viewBox="0 0 48 40">${['M24 33.5v.01', 'M16.6 25.4a10.6 10.6 0 0 1 14.8 0', 'M10.2 18.6a19.8 19.8 0 0 1 27.6 0', 'M3.8 11.8a29 29 0 0 1 40.4 0'].map((d, i) => `<path class="${i < level ? 'on' : ''}" d="${d}"/>`).join('')}</svg></div>`;
    } else if (kind === 'bubble') {
      const { title, who, text, own, page } = each, letters = [...text], steps = pick(text), typed = Math.max(0, age - pause) / (letters.filter(letter => letter !== '\n').length * .024 + (text.split('\n').length - 1) * breath) * steps.at(-1);
      const seen = own ? steps.filter(step => step <= typed).length : letters.length, blink = own && (seen < letters.length || Math.floor(age * 2) % 2 === 0);
      html += `<div class="bubble" data-seat><div class="title"><span>${safe(title)}</span>${page ? `<i>${Array.from({ length: page[1] }, (_, i) => `<u class="${i <= page[0] ? 'read' : ''}"></u>`).join('')}</i>` : ''}</div>
        <p>${who ? `<b>${who}</b>` : ''}<span class="${blink ? 'cursor' : ''}">${safe(letters.slice(0, seen).join(''))}</span><span class="rest">${safe(letters.slice(seen).join(''))}</span></p></div>`;
    } else if (kind === 'radio') html += `<div class="radio"><small>${safe(each.channel)}</small>${safe(each.text)}</div>`;
    else if (kind === 'name') html += `<div class="name">${safe(each.text)}</div>`;
    else html += `<div class="end">${each.lines.map((text, i) => { const seen = Math.floor((age - each.starts[i]) * 26) + 1; return `<p>${seen > 0 ? safe([...text].slice(0, seen).join('')) : ''}</p>`; }).join('')}</div>`;
  }
  return html;
}

const browser = await webkit.launch();
try {
  const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })).newPage();
  await page.setContent(sheet);
  let before, last;
  for (let n = 0; n < Math.round(length * fps); n++) {
    const html = markup(n), anchor = html.includes('data-seat') ? anchorAt(n) : null, key = html + anchor, file = `${out}/${String(n).padStart(4, '0')}.png`;
    if (key === before) copyFileSync(last, file);
    else {
      await page.evaluate(([html, anchor, W, H]) => {
        document.body.innerHTML = html;
        const box = document.querySelector('[data-seat]');
        if (!box) return;
        const w = box.offsetWidth, h = box.offsetHeight, x = anchor[0] * W, y = anchor[1] * H, margin = 54, left = Math.max(margin, Math.min(W - margin - w, x - w / 2)), top = Math.max(margin, Math.min(y - h, H - h - margin));
        box.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
        box.style.setProperty('--tail', Math.max(64, Math.min(w - 64, x - left)) + 'px');
      }, [html, anchor, W, H]);
      await page.screenshot({ path: file, omitBackground: true });
    }
    before = key; last = file;
  }
} finally { await browser.close(); }
