// 사진을 보게 해(callClaude, Read만) 1) 그 건물이 맞는지 판정하고 2) 항목마다 값을 적는다. 사진에 안 보이는 값은 null이다.
// 단계 1(그 건물 정면 사진)·2(그 건물 다른 사진: 옆·뒤·멀리·배경·조감도)는 사진 역할로 나뉘고, 단계 4는 항공 사진이다.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { LOOKS, F, safe, writeJson, readJson } from './lib.mjs';
import { ask } from './ask.mjs';
import { ITEMS, ITEM_LABEL, cleanItem, itemsSchema } from './schema.mjs';

const ROLES = ['front', 'side', 'rear', 'far', 'background', 'rendering', 'other'];
const photoSchema = { type: 'object', properties: { index: { type: 'integer' }, same: { type: 'string', enum: ['yes', 'no', 'unsure'] }, exterior: { type: 'boolean', description: '이 사진에서 그 건물의 바깥 모습(벽·창·층수)이 보이는가. 실내, 행사 장면, 도면, 나무·사람이 가린 사진, 교문·안내판만 찍힌 사진은 false' }, role: { type: 'string', enum: ROLES }, angleDeg: { type: 'number', description: '사진을 찍은 쪽이 건물 정면에서 얼마나 돌아 있는가: 정면 앞 0, 정면을 볼 때 오른쪽으로 갈수록 +, 왼쪽은 −, 뒤 180' }, floorsSeen: { type: ['integer', 'null'] }, evidence: { type: 'string' } }, required: ['index', 'same', 'exterior', 'role', 'evidence'] };
export const readSchema = { type: 'object', properties: { units: { type: 'array', items: { type: 'object', properties: { key: { type: 'string' }, photos: { type: 'array', items: photoSchema }, items: itemsSchema(), wrong: { type: ['object', 'null'], properties: { why: { type: 'string' }, floorsSeen: { type: ['integer', 'null'] } }, required: ['why'] } }, required: ['key', 'photos', 'items'] } } }, required: ['units'] };

const FORM = `항목(items)마다 {value, photo, evidence}를 적는다. 사진에 보이지 않는 항목은 null이다. 짐작하지 않는다.
- wallFinish: 벽 재료 한 가지(stucco·brick·tile·stone·panel·glass·long-brick·block·concrete·stone-rough·stone-large·metal-cassette·metal-rib·terracotta·wood·mosaic 중에서 가장 닮은 것)
- wallColor: wall(벽 색), trim(띠·모서리), frame(창틀), glass(유리) 모두 #rrggbb. 사진에서 보이는 실제 색이다. bands는 세로·가로 색 띠(건물 높이를 0~1로 본 from/to와 color).
- window: kind(pair·ribbon·curtain·tall·punch·grid·slit·balcony·corridor·lattice·arch), perFloor는 정면 한 층에서 센 창 수.
- floors: 사진에서 센 층수(지하 제외). 센 층수가 확실할 때만.
- ground: 1층 kind(glass·shops·stone·piloti)와 color.
- roof: shape(flat·gable·hip·shed·pyramid·dome·barrel)와 color. 지붕이 보일 때만.
- entrance: kind(glass·canopy·arch·door·steps·gate)와 한 줄 note.
- sign: 건물에 붙은 실제 간판 글자 그대로(text), color, back(간판 바탕색 또는 null), where(top·canopy·side).
- feature: 이 건물을 다른 건물과 구별하는 눈에 띄는 부위 한 문장(text). 종류 공통 모양으로 안 되는 부위(탑, 첨탑, 둥근 모서리, 돌출 캐노피, 큰 계단, 아치, 기둥열 같은 것)는 extra에 부품으로 적는다. extra의 좌표는 건물 정면 기준이다: u는 정면 왼쪽 끝에서 오른쪽으로 m, y는 바닥에서 위로 m, w는 벽에서 바깥으로 m. op: bevel{at,size[가로,높이,깊이],color,soft} rod{from,to,radius,color} ball{at,size,color} turn{at,profile[[반지름,높이],...],sides,color} loft{path,radius,color} wall{u0,u1,y0,y1,w0,w1,finish,color}. 부품은 60개 이하로 큼직한 것만.
photo는 value를 읽은 사진의 index다.`;

const unitText = (u, photos, near) => `### 건물 ${u.key}
이름: ${u.names.length ? u.names.join(' / ') : u.name} · 종류: ${u.kind} · 용도: ${u.use ?? '?'} · 지도의 층수 ${u.floors ?? '?'}층, 높이 ${u.heightM ?? '?'}m, 바닥 넓이 ${u.areaM2}㎡, 지은 해 ${u.year ?? '?'}
정면이 향한 방위: ${u.facing}° (북 0, 동 90). 가까운 이름 있는 곳: ${near.join(', ') || '없음'}
사진:
${photos.map((p, i) => `  ${i}. ${p.rel} (${p.source}, ${p.page ?? ''}${p.heading != null ? `, 찍은 방향 ${p.heading}°` : ''})`).join('\n')}`;

export function readPrompt(batch) {
  return `각 건물마다 아래 사진 파일을 Read로 모두 열어 본다(현재 폴더 기준 경로). 본 것만 적는다.
0) 사진마다 exterior를 먼저 정한다: 그 건물의 바깥 모습이 보이면 true, 실내·행사·도면·나무만 보이는 사진·교문이나 표지석만 찍힌 사진·다른 건물이 주인공인 사진은 false이고 이때 same은 no다. 같은 교문·같은 나무 사진이 여러 건물에 붙어 올 수 있으므로, 사진에 실제로 찍힌 건물이 위 건물인 근거(간판 글자, 층수, 옆 건물)가 없으면 yes로 하지 않는다.
1) 사진마다 same: 이 사진에 찍힌 주된 건물이 위 건물과 같은지. 간판 글자, 층수, 옆 건물, 위치 근거로 판단하고 evidence에 근거를 적는다. 확신이 없으면 unsure, 다른 건물이면 no.
   role: front(정면에서 본), side, rear, far(멀리서 본 전경), background(행사·뉴스 사진 배경), rendering(조감도·CG), other. angleDeg와 floorsSeen도 적는다.
2) same이 yes인 사진에서만 항목 값을 읽는다.
3) 사진에 찍힌 건물의 층수가 지도의 층수와 3층 넘게 다르면 wrong에 이유와 센 층수를 적는다(지도가 엉뚱한 건물에 이어졌을 수 있다).
${FORM}
${batch.map(({ unit, photos, near }) => unitText(unit, photos, near)).join('\n\n')}
결과는 units 배열에 건물 key마다 하나씩.`;
}

/** 읽은 결과를 항목 값과 단계로 바꾼다. 건물이 아니라고 한 사진, 불확실한 사진에서 읽은 값은 버린다. */
export function interpret(raw, photos) {
  raw.photos = raw.photos.map(p => p.exterior === false && p.same === 'yes' ? { ...p, same: 'no', evidence: '외관이 보이지 않는다: ' + p.evidence } : p);
  const ok = new Map(raw.photos.filter(p => p.same === 'yes').map(p => [p.index, p])), items = {}, dropped = [];
  for (const name of ITEMS) {
    const entry = raw.items?.[name]; if (!entry || entry.value == null) continue; const p = ok.get(entry.photo ?? 0);
    if (!p) { dropped.push(`${name}: 같은 건물이라고 본 사진이 아니다`); continue; }
    const { value, drop } = cleanItem(name, entry.value); dropped.push(...drop.map(d => name + ': ' + d)); if (value == null) continue;
    const ph = photos[p.index], step = p.role === 'front' ? 1 : 2;
    items[name] = { value, step, from: { kind: p.role === 'rendering' ? '조감도' : '사진', role: p.role, file: ph?.file, page: ph?.page ?? ph?.url ?? null, source: ph?.source, license: ph?.license ?? null, author: ph?.author ?? null }, evidence: entry.evidence ?? p.evidence };
  }
  return { items, photos: raw.photos.map(p => ({ ...p, file: photos[p.index]?.file })), wrong: raw.wrong ?? null, dropped };
}

/** 한 번에 3건물. photos: {rel, file, source, page, ...}[] */
export async function readBatch(batch, { label = 'read', deps } = {}) {
  const out = await ask({ role: 'read', tools: ['Read'], schema: readSchema, prompt: readPrompt(batch), label, deps });
  return new Map(batch.map(({ unit, photos }) => { const raw = out.units?.find(u => u.key === unit.key); return [unit.key, raw ? interpret(raw, photos) : null]; }));
}

// ── 항공 사진(단계 4) ──
const AERIAL_ITEMS = ['wallColor', 'window', 'floors', 'wallFinish'];
export const aerialSchema = { type: 'object', properties: { units: { type: 'array', items: { type: 'object', properties: { key: { type: 'string' }, items: itemsSchema(AERIAL_ITEMS) }, required: ['key', 'items'] } } }, required: ['units'] };
export function aerialCrops(units, python, zone) {
  const jobs = units.map(u => { const [lon, lat] = u.tileCenter, ring = u.made.building.ring.map(([x, z]) => [lon + x / 88400, lat - z / 111000]); return { out: join(LOOKS, safe(u.id), 'aerial.jpg'), ring, pad: 24 }; });
  writeJson(join(LOOKS, '.aerial-jobs.json'), jobs);
  const done = JSON.parse(execFileSync(python, [join(new URL('.', import.meta.url).pathname, 'aerial.py'), F, zone, join(LOOKS, '.aerial-jobs.json')], { encoding: 'utf8' }));
  return new Map(units.map((u, i) => [u.key, done[i] ? 'aerial.jpg' : null]));
}
export async function readAerial(batch, { deps } = {}) {
  const prompt = `각 건물의 위에서 본 항공 사진을 Read로 열어 본다(노란 선이 그 건물의 윤곽). 높은 건물은 옆면이 밀려 보이므로 거기서 벽 색, 세로 띠, 발코니 줄, 층 줄무늬를 읽는다. 읽을 수 있는 항목만 적고 나머지는 null이다. 짐작하지 않는다.
- wallColor: wall·trim·frame·glass(#rrggbb), bands(색 띠). - window: kind(balcony 줄이 보이면 balcony, 가로 띠 창이면 ribbon 등)와 perFloor는 적지 않아도 된다. - floors: 옆면의 층 줄무늬를 센 값(확실할 때만). - wallFinish: 재료가 구별될 때만. photo는 0.
${batch.map(({ unit, rel }) => `### ${unit.key} · ${unit.names[0] ?? unit.name} · 지도 ${unit.floors}층 ${unit.heightM}m · 정면 방위 ${unit.facing}°\n  항공 사진: ${rel}`).join('\n')}
결과는 units 배열에 건물 key마다 하나씩.`;
  const out = await ask({ role: 'read', tools: ['Read'], schema: aerialSchema, prompt, label: 'aerial', deps });
  return new Map(batch.map(({ unit, rel }) => { const raw = out.units?.find(u => u.key === unit.key), items = {}; for (const name of AERIAL_ITEMS) { const e = raw?.items?.[name]; if (!e || e.value == null) continue; const { value } = cleanItem(name, e.value); if (value != null) items[name] = { value, step: 4, from: { kind: '항공 사진', file: rel, source: 'vworld-tiles' }, evidence: e.evidence }; } return [unit.key, items]; }));
}
