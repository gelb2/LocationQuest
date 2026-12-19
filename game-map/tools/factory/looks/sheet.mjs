// 그림 맞붙이기(크롬 한 장면에 그려 찍는다): 사진 | 모형 한 쌍, 그리고 한 장짜리 대조 그림.
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const esc = s => String(s ?? '').replace(/[&<>]/gu, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const uri = file => file ? 'data:image/jpeg;base64,' + readFileSync(file).toString('base64') : 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
async function render(html, out, width, height) {
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
  try { const page = await browser.newPage({ viewport: { width, height } }); await page.setContent(html); await page.locator('body > div').screenshot({ path: out, type: 'jpeg', quality: 86 }); } finally { await Promise.race([browser.close(), new Promise(done => setTimeout(done, 5000))]); }
}
/** 한 쌍: 왼쪽 사진, 오른쪽 모형. 둘 다 높이 420px. */
export async function pairImage(photo, model, out, label) {
  await render(`<body style="margin:0;background:#111;color:#ddd;font:14px sans-serif"><div style="display:flex;gap:6px"><figure style="margin:0"><img src="${uri(photo)}" style="height:420px;display:block"><figcaption style="padding:3px 6px">사진 · ${esc(label)}</figcaption></figure><figure style="margin:0"><img src="${uri(model)}" style="height:420px;display:block"><figcaption style="padding:3px 6px">모형</figcaption></figure></div></body>`, out, 1100, 460);
}
/** 대조 그림 한 장: 건물마다 사진 | 모형(가능하면) | 상태. cols 개씩 줄을 맞춘다. */
export async function contactSheet(rows, out, cols = rows.length > 40 ? 8 : 4) {
  const width = 1800, cell = r => `<div style="width:${Math.floor(width / cols) - 8}px;background:#1b1b1b;margin:4px;padding:3px;box-sizing:border-box;color:#ddd;font:${cols > 4 ? 10 : 12}px sans-serif"><div style="display:flex;gap:2px"><img src="${uri(r.photo)}" style="width:50%;height:${cols > 4 ? 70 : 120}px;object-fit:cover;background:#333"><img src="${uri(r.model)}" style="width:50%;height:${cols > 4 ? 70 : 120}px;object-fit:cover;background:#333"></div><div style="padding:2px 1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"><b>${esc(r.name)}</b><br><span style="color:${r.color ?? '#aaa'}">${esc(r.status)}</span></div></div>`;
  await render(`<body style="margin:0;background:#000"><div style="display:flex;flex-wrap:wrap;width:${width}px">${rows.map(cell).join('')}</div></body>`, out, width, 400);
}
