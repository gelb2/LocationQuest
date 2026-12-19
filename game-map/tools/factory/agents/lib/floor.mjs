// 서울 그래픽 하한(남산 디오라마, floor-reference)과 사용자가 준 화면(user)을 열어 판정 지시문에 쓴다(설계 21절: 읽은 자료는 읽은 수·구역 안 수·채택 수를 sources의 Tracker로 적는다).
//   floor-reference  .git/team/reference/astra-namsan/ (PLAN.md, site/cover.jpg, site/view-*.webp)  층 명소(3단계)·건물(4단계)·지면(7단계)의 agents 줄
//   user             .local-data/docs/reference/user-dislike-outskirts.png(사용자가 싫다고 한 외곽 화면)  층 지면의 agents 줄
// rows는 연 글자 줄 수나 그림 파일 수, inZone은 이 구역의 판정에 걸리는 수(기준 자료는 구역을 가리지 않아 고른 줄 전부), adopt는 지시문에 실제로 넣은 줄이나 그림 수다.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { sectionOf, sha256 } from './docs.mjs';
import { HUB, OUT, locate } from './paths.mjs';

const TEAM = join(HUB, '.git/team'), LOCAL = join(HUB, '.local-data');
const REF = 'reference/astra-namsan';
const KEYS = {
  명소: /외형|기준 화면|같은 구도|대조 시트|건물|창|벽|지붕|입체|표면/,
  건물: /건물|창|벽|외피|지붕|인스턴스|담장|간판|모듈/,
  지면: /지면|도로|광장|바닥|그림자|접촉|나무|숲|벤치|난간|계단|화단|사람|빛|안개/,
};

const LIGHT = { 한낮: ['site/view-10.webp', 'site/view-20.webp', 'site/view-30.webp', 'site/v10.jpg', 'site/cover.jpg'], 노을: ['site/view-01.webp', 'site/view-11.webp', 'site/view-21.webp', 'site/view-31.webp'], 밤: ['site/view-02.webp', 'site/view-12.webp', 'site/view-22.webp', 'site/view-32.webp', 'site/v02.jpg'], '영상 프레임': ['yt-maxres1.jpg', 'yt-maxres2.jpg', 'yt-maxres3.jpg', 'yt-thumb.jpg'] };
const labelSvg = (text, width) => Buffer.from(`<svg width="${width}" height="24"><rect width="${width}" height="24" fill="#000a"/><text x="6" y="17" font-size="14" font-family="Apple SD Gothic Neo" fill="#fff">${text.replace(/&/g, '&amp;')}</text></svg>`);

/** 기준 그림을 빛(한낮·노을·밤)과 영상 프레임으로 묶은 시트 넷. 시트마다 들어간 원본 파일의 이름과 해시를 돌려준다. 우리 화면의 같은 빛 시트와 함께 판정에 준다. */
export async function buildFloorSheets() {
  const dir = join(OUT, 'floor-sheets');
  mkdirSync(dir, { recursive: true });
  const sheets = [];
  for (const [light, files] of Object.entries(LIGHT)) {
    const present = files.filter(rel => existsSync(join(TEAM, REF, rel)));
    if (!present.length) continue;
    const sources = present.map(rel => ({ rel: `${REF}/${rel}`, sha256: sha256(readFileSync(join(TEAM, REF, rel))) }));
    const cell = 640, rows = Math.ceil(present.length / 2);
    const tiles = await Promise.all(present.map(async (rel, n) => ({ input: await sharp(join(TEAM, REF, rel)).resize(cell, Math.round(cell * 0.62), { fit: 'cover' }).composite([{ input: labelSvg(rel.replace('site/', ''), cell), top: 0, left: 0 }]).jpeg({ quality: 86 }).toBuffer(), left: (n % 2) * cell, top: Math.floor(n / 2) * Math.round(cell * 0.62) })));
    const out = join(dir, `floor-${light === '영상 프레임' ? 'video' : { 한낮: 'day', 노을: 'dusk', 밤: 'night' }[light]}.jpg`);
    await sharp({ create: { width: cell * 2, height: rows * Math.round(cell * 0.62), channels: 3, background: '#111' } }).composite(tiles).jpeg({ quality: 86 }).toFile(out);
    sheets.push({ light, path: out, name: out.split('/').pop(), sources });
  }
  return sheets;
}

let tracker;
async function trackerFor(run) {
  const { Tracker } = await import(pathToFileURL(locate('game-map/tools/factory/sources/track.mjs').path));
  tracker = new Tracker({ reader: 'agents', run });
  return tracker;
}

/** 기준 자료를 열고 읽은 줄을 적고, 판정 지시문에 넣을 글과 그림을 돌려준다. 같은 실행(run)·구역에서는 줄을 한 번만 적는다. */
export async function readFloorReferences({ zone, run = process.env.FACTORY_RUN ?? `agents-${zone}-${new Date().toISOString().slice(0, 10)}` } = {}) {
  const plan = readFileSync(join(TEAM, REF, 'PLAN.md'), 'utf8'), all = plan.split('\n');
  const spots = [sectionOf(plan, '### 2-3.'), sectionOf(plan, '### 검증 방법')];
  const techniques = sectionOf(plan, '### 2-2.').split('\n');
  const picked = { 명소: spots.join('\n').split('\n').filter(Boolean), 건물: techniques.filter(line => KEYS.건물.test(line)), 지면: techniques.filter(line => KEYS.지면.test(line)) };
  const sheets = await buildFloorSheets();
  const images = sheets.map(sheet => ({ rel: sheet.name, path: sheet.path, light: sheet.light, sources: sheet.sources }));
  for (const image of images) { const meta = await sharp(image.path).metadata(); image.size = [meta.width, meta.height]; }
  const sourceCount = sheets.reduce((n, s) => n + s.sources.length, 0);
  const dislike = join(LOCAL, 'docs/reference/user-dislike-outskirts.png');
  const user = existsSync(dislike) ? { path: dislike, size: await sharp(dislike).metadata().then(m => [m.width, m.height]) } : null;
  const counts = {};
  const done = join(OUT, 'reads-done', `${run}-${zone}-sheets.json`);
  if (!existsSync(done)) {
    const t = await trackerFor(run);
    for (const layer of ['명소', '건물', '지면']) {
      const read = t.read(`team:${REF}/PLAN.md`, layer);
      read.row(all.filter(line => line.trim()).length); read.inZone(picked[layer].length); read.adopt('서울 하한 기준 줄', picked[layer].length);
      read.end(); counts[`floor-reference|${layer}|PLAN.md`] = { rows: all.filter(l => l.trim()).length, inZone: picked[layer].length, adopted: picked[layer].length };
    }
    // 판정에 실제로 준 시트에 들어간 원본 파일마다 한 줄(시트 4장, 원본 파일 수는 sourceCount).
    for (const sheet of sheets) for (const source of sheet.sources) {
      const shot = t.read(`team:${source.rel}`, '명소');
      shot.row(1); shot.inZone(1); shot.adopt(`서울 하한 기준 시트(${sheet.light})`, 1); shot.end();
    }
    counts['floor-reference|명소|그림(시트 원본)'] = { rows: sourceCount, inZone: sourceCount, adopted: sourceCount, sheets: sheets.length };
    if (user) {
      const read = t.read('local:docs/reference/user-dislike-outskirts.png', '지면');
      read.row(1); read.inZone(1); read.adopt('사용자가 싫다고 한 외곽 화면', 1); read.end();
      counts['user|지면|user-dislike-outskirts.png'] = { rows: 1, inZone: 1, adopted: 1 };
    }
    mkdirSync(join(OUT, 'reads-done'), { recursive: true });
    writeFileSync(done, JSON.stringify({ run, zone, counts, at: new Date().toISOString() }, null, 1));
  } else Object.assign(counts, JSON.parse(readFileSync(done, 'utf8')).counts);
  return { picked, images, user, counts, run };
}

/** 판정 지시문에 붙이는 글. */
export function floorText({ picked, images, user }) {
  return [
    '## 서울 그래픽 하한(남산 디오라마) 기준에서 고른 줄',
    '비교 그림에서 우리 화면이 이 기준에 못 미치면 materials와 surroundings를 틀린 것으로 센다.',
    `### 외형 기준과 대조 방법\n${picked.명소.join('\n')}`,
    `### 건물에 걸리는 기법\n${picked.건물.join('\n')}`,
    `### 지면·주변에 걸리는 기법\n${picked.지면.join('\n')}`,
    `기준 시트(작업 폴더): ${images.map(image => `${image.rel}(${image.light})`).join(', ')}. 남산 디오라마의 한낮·노을·밤 화면과 영상 프레임을 빛별로 묶은 것이다. 우리 비교 그림(compare.jpg는 한낮과 노을)을 같은 빛의 시트와 나란히 보고 입체감·표면·빛·주변 밀도가 낮은지 본다.`,
    user ? '사용자가 싫다고 한 외곽 화면: 작업 폴더의 user-dislike.png. 우리 화면의 주변(surroundings)이 이 화면처럼 비어 있거나 평평하면 surroundings를 틀린 것으로 센다.' : '',
  ].filter(Boolean).join('\n\n');
}
