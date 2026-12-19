// 보고서용 낮 그림 시트: 광주 한 장, 서울 구역마다 한 장. 칸이 크고 이름과 거리를 크게 적는다.
//   행: 건널목 자리, 종류별 한 채(기준). 열: 거리 네 가지. 낮(day) 그림만.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { F } from './compare.mjs';
import { baselineFile } from './build.mjs';
import { root } from './lib.mjs';
import { kinds } from './kinds.mjs';

const W = 640, H = 400, HEAD = 70, ROWH = H + 40;
const cols = [['wall', '벽 앞'], ['near', '건물 정면'], ['street', '길 건너'], ['above', '위에서']];
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const text = (w, h, lines) => Buffer.from(`<svg width="${w}" height="${h}">${lines.map(([t, x, y, size, fill = '#fff', weight = 700]) => `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" font-family="Apple SD Gothic Neo" fill="${fill}">${esc(t)}</text>`).join('')}</svg>`);
const away = camera => camera ? Math.round(Math.hypot(camera[0] - camera[3], camera[1] - camera[4], camera[2] - camera[5])) : null;
const kindTitle = t => `${t.name || t.use || '이름·용도 자료 없음'} ${t.floors ? t.floors + '층' : ''} ${Math.round(t.heightM)}m`.trim();

async function sheet(title, rows, file) {
  const width = W * cols.length, height = HEAD + rows.length * ROWH, items = [];
  for (const [r, row] of rows.entries()) {
    const top = HEAD + r * ROWH;
    items.push({ input: text(width, 36, [[row.label, 12, 28, 26, '#f2f2f2']]), left: 0, top });
    for (const [c, [name, label]] of cols.entries()) {
      const p = row.pictures.find(q => q.distance === name), file2 = p?.file && existsSync(p.file) ? p.file : null, d = name === 'above' ? '폭 120m' : (p?.camera ? away(p.camera) + 'm' : '');
      const tile = file2 ? await sharp(file2).resize(W, H, { fit: 'cover' }).toBuffer() : await sharp({ create: { width: W, height: H, channels: 3, background: '#400' } }).png().toBuffer();
      const cap = text(W, 40, [[`${label}${file2 ? ' · ' + d : ' · 그림 없음'}`, 12, 30, 24]]);
      items.push({ input: tile, left: c * W, top: top + 40 }, { input: await sharp({ create: { width: W, height: 40, channels: 4, background: '#000c' } }).composite([{ input: cap }]).png().toBuffer(), left: c * W, top: top + 40 });
    }
  }
  items.unshift({ input: text(width, HEAD, [[title, 16, 48, 40]]), left: 0, top: 0 });
  mkdirSync(dirname(file), { recursive: true });
  await sharp({ create: { width, height, channels: 3, background: '#111' } }).composite(items).jpeg({ quality: 86 }).toFile(file);
  return file;
}

/** 광주 기준 그림(낮). */
export async function gwangjuSheet(file) {
  const base = JSON.parse(readFileSync(baselineFile, 'utf8')), by = (prefix, extra = () => true) => base.pictures.filter(p => p.file && p.id.startsWith(prefix) && p.time === 'day' && extra(p)).map(p => ({ ...p, file: join(root, p.file) }));
  const rows = [
    ...base.spots.map(s => ({ label: `광주 · 건널목 ${s.tile} · ${kindTitle(s.target)}`, pictures: by(s.tile + '-') })),
    ...Object.entries(base.kinds).filter(([, e]) => e).map(([k, e]) => { const ref = e.samples.find(x => x.id === e.reference); return { label: `광주 · ${kinds[k]}(기준) · ${kindTitle(ref.target)}`, pictures: by(e.reference + '-') }; }),
  ];
  return sheet('광주 기준 그림 · 낮', rows, file);
}

/** 서울 구역 그림(낮). `compare --pictures`가 만든 결과 파일과 그림 폴더를 읽는다. */
export async function seoulSheet(zone, file) {
  const dir = F + 'baseline/', result = JSON.parse(readFileSync(dir + zone + '.json', 'utf8')), b6 = result.checks.B6;
  if (!b6.sheets) throw new Error(zone + ': --pictures로 그림을 먼저 만든다');
  const rows = b6.sheets.map((s, i) => {
    const id = s.kind === 'crossing' ? `${zone}-cross${b6.sheets.filter(x => x.kind === 'crossing').indexOf(s) + 1}` : `${zone}-kind-${s.kind}`;
    const t = s.kind === 'crossing' ? s.spot.target : s.target, label = s.kind === 'crossing' ? `서울 ${zone} · 건널목 ${b6.sheets.filter(x => x.kind === 'crossing').indexOf(s) + 1} · ${kindTitle(t)}` : `서울 ${zone} · ${s.label} · ${kindTitle(t)}`;
    return { label, pictures: s.cameras.filter(c => c.id.startsWith(id + '-') && c.id.endsWith('-day')).map(c => ({ distance: c.id.slice(id.length + 1).split('-')[0], camera: c.camera, file: dir + 'pictures/' + c.id + '.webp' })) };
  });
  return sheet(`서울 ${zone} 그림 · 낮`, rows, file);
}
