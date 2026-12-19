// 명소 전용 모형을 여러 곳씩 묶어 만든다. 한 곳씩 만들던 길(loop.mjs)은 호출마다 설명서 350KB를 다시 읽혀 값의 대부분이 거기서 났다.
// 여기서는 부품 모형에 필요한 문서만 주고 한 호출에 `size`곳을 만든다. 같은 건물을 가리키는 명소는 한 번만 만든다.
// 결과: F/agents/models/<건물키의 / 를 _ 로>.json = {v, key, landmarks, from, call, model}
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { callClaude } from './claude.mjs';
import { loadDocs, renderDocs } from './docs.mjs';
import { F, OUT } from './paths.mjs';
import { gunzipSync } from 'node:zlib';
import { loadList, usablePhotos, wallsOf } from './subject.mjs';
import { zoneTiles } from './loop.mjs';

const opsFile = new URL('../../../../src/world-real/factory/ops.json', import.meta.url), KNOWN = JSON.parse(readFileSync(opsFile, 'utf8')).ops, BODY = new Set(['wall', 'envelope', 'tower', 'loft']);
export const modelFile = key => join(OUT, 'models', key.replaceAll('/', '_') + '.json');
const SCHEMA = { type: 'object', additionalProperties: false, required: ['models'], properties: { models: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['key', 'basis', 'model'],
  properties: { key: { type: 'string' }, basis: { type: 'string', description: '생김새를 무엇에서 정했나: 사진 번호 또는 자료와 같은 용도의 실제 건물에 대해 아는 것' }, model: { type: 'object', description: '부품 모형 {v:1,name,facing,floors,heightM,table,ops}' } } } } } };

/** 모형의 문제를 문장으로, 없으면 null. */
export function problem(model, floors) {
  if (model?.v !== 1 || !Array.isArray(model.ops)) return '형식이 아니다';
  const bad = model.ops.find(op => !KNOWN[op.op]);
  if (bad) return `없는 부품 ${bad.op}`;
  if (!model.ops.some(op => BODY.has(op.op))) return '본체(wall·envelope·tower·loft)가 없다';
  if (model.ops.length < (floors > 2 ? 10 : 7)) return `부품이 ${model.ops.length}개뿐이다`;
  return model.ops.length > 4000 ? '부품이 4,000개를 넘는다' : null;
}

// 구역의 대조표와 자동 설정을 한 번만 읽어 건물키로 찾는다.
const books = new Map();
function bookOf(zone) {
  if (!books.has(zone)) {
    const book = new Map(), read = file => existsSync(file) ? JSON.parse(gunzipSync(readFileSync(file))).buildings : {};
    for (const tile of zoneTiles(zone)) { const shape = read(join(F, 'shape', tile + '.json.gz')); for (const [key, facts] of Object.entries(read(join(F, 'facts', tile + '.json.gz')))) book.set(key, { key, tile, facts, shape: shape[key] ?? null }); }
    books.set(zone, book);
  }
  return books.get(zone);
}
const seenPhotos = new Map(), photosOf = id => { if (!seenPhotos.has(id)) seenPhotos.set(id, usablePhotos(id)); return seenPhotos.get(id); };

export function pending(zone) {
  const book = bookOf(zone), groups = new Map(), lost = [];
  const guided = new Set(existsSync(join(F, 'run/published', zone + '.json')) ? JSON.parse(readFileSync(join(F, 'run/published', zone + '.json'))).models.map(m => m.building) : []);
  for (const item of loadList().filter(i => i.zone === zone && ['building', 'gate'].includes(i.kind))) {
    const where = item.keys.map(key => book.get(key)).find(Boolean);
    if (!where) { lost.push(item.name); continue; }
    if (guided.has(where.key)) continue;
    if (!groups.has(where.key)) groups.set(where.key, { where, items: [] });
    groups.get(where.key).items.push(item);
  }
  const photos = group => group.items.flatMap(i => photosOf(i.id));
  const list = [...groups.values()].filter(g => !existsSync(modelFile(g.where.key))).map(g => ({ ...g, photos: photos(g) }));
  const weight = g => (g.items.some(i => i.class === '명소') ? 0 : g.photos.length ? 1 : Math.min(...g.items.map(i => i.rank ?? 3)) + 1);
  return { list: list.sort((a, b) => weight(a) - weight(b)), total: groups.size, lost };
}

function brief({ where, items, photos }, zone) {
  const f = where.facts, use = value => value?.use ?? null;
  return { key: where.key, names: items.map(i => i.name), use: use(f.use), structure: use(f.structure), approved: use(f.approved), floors: use(f.floors), heightM: use(f.height), roof: f.roof ? { shape: f.roof.use, material: f.roof.material } : null,
    areaM2: f.id?.areaM2, shops: f.shops ?? undefined, now: where.shape ? { facade: where.shape.facade, roof: where.shape.roof, entrance: where.shape.entrance } : undefined,
    walls: (wallsOf(zone, where) ?? []).sort((a, b) => b.lengthM - a.lengthM).slice(0, 12), photos: photos.slice(0, 2).map(p => `photos/${p.id}.jpg`) };
}

export async function makeBatch({ config, zone, group }) {
  const work = join(tmpdir(), `lq-batch-${randomUUID()}`); mkdirSync(join(work, 'photos'), { recursive: true });
  for (const g of group) for (const p of g.photos.slice(0, 2)) await sharp(p.path).rotate().resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82 }).toFile(join(work, 'photos', `${p.id}.jpg`));
  const want = new Set(['설계 1.7 부품 모형', '설계 10.5 부품 모형의 검사', 'ops.json 부품 함수 목록', '설계 5.1 외벽 목록 50종']);
  const docs = loadDocs([...config.docs.settingsForm, ...config.docs.modelForm].filter(d => want.has(d.name)));
  const sample = readFileSync(join(F, 'agents/landmarks/cheongnyangni-sejongdaewang-memorial-hall/model-1/make-out.json'), 'utf8');
  const prompt = [
    '너는 서울 건물의 부품 모형(JSON)을 만드는 제작자다. 아래 건물마다 하나씩, 서로 다른 모형을 만든다. 빠뜨리는 건물이 있으면 안 된다.',
    ['규칙:', '1. `ops.json`의 이름과 인자 범위만 쓴다. 본체는 실제 윤곽(outline)을 쓰는 wall·envelope·tower·loft 가운데 하나 이상이다.',
      '2. 사진이 있으면 Read로 열어 보고 그대로 옮긴다. 사진이 없으면 이름·용도·지은 해·구조·층수와, 네가 그 건물(대학 본관, 병원, 교회, 학교, 백화점 등)에 대해 실제로 아는 것으로 정한다. 모르는 것을 안다고 적지 않고 basis에 무엇으로 정했는지 쓴다.',
      '3. 그 건물을 알아보게 하는 부위를 넣는다: 정면 출입구와 캐노피, 이름 간판(plate), 층 띠와 창 격자, 옥상 설비, 계단, 용도에 맞는 것(교회 첨탑, 학교 현관과 시계, 병원 응급실 캐노피, 상가 1층 점포). 부품은 3층 이상 10개, 2층 이하 7개를 넘긴다.',
      '4. 벽 번호와 방위는 walls를 쓴다. 정면은 길 쪽 또는 가장 긴 벽이다. 높이와 층수는 자료 값을 쓴다.', '5. 설명 글을 붙이지 않는다.'].join('\n'),
    renderDocs(docs), '## 본보기(세종대왕기념관)\n' + JSON.stringify(JSON.parse(sample).model).slice(0, 5200) + ' …', '## 건물\n' + JSON.stringify(group.map(g => brief(g, zone))),
  ].join('\n\n');
  try {
    const made = await callClaude({ role: 'make-batch', model: config.models['make-model'], schema: SCHEMA, tools: ['Read'], prompt, cwd: work, limits: config.limits, label: `${group.length}곳 ${group[0].items[0].name} 외`, docs: docs.map(d => ({ name: d.name })) });
    mkdirSync(join(OUT, 'models'), { recursive: true });
    const result = { ok: [], bad: [] };
    for (const g of group) {
      const out = made.output.models.find(m => m.key === g.where.key), why = out ? problem(out.model, g.where.facts.floors?.use ?? 1) : '결과에 없다';
      if (why) { result.bad.push(`${g.items[0].name}: ${why}`); continue; }
      writeFileSync(modelFile(g.where.key), JSON.stringify({ v: 1, key: g.where.key, landmarks: g.items.map(i => i.id), from: g.photos.length ? 'photo' : 'record', basis: out.basis, call: made.id, model: { ...out.model, building: g.where.key } }));
      result.ok.push(g.items[0].name);
    }
    return result;
  } finally { rmSync(work, { recursive: true, force: true }); }
}
