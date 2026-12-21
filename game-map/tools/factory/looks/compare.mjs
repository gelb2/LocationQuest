// 대조: 모형을 사진과 비슷한 방향으로 찍어 사진과 나란히 놓고, 만든 호출과 다른 호출이 항목마다 맞음/다름을 판정한다.
// 다르면 고칠 값을 적어 look을 고치고 다시 찍는다(최대 3번). 1~4단계로 채운 항목은 사진(또는 항공 사진)과, 5~7단계로 채운 항목은 기록과 맞춘다.
import { comparisonProof } from './proof.mjs';
import { join } from 'node:path';
import { faces, frontOf } from '../../../src/world-real/jongno/facade-kit.js';
import { LOOKS, safe } from './lib.mjs';
import { ask } from './ask.mjs';
import { ITEMS, ITEM_LABEL, cleanItem, itemsSchema, lookFromItems } from './schema.mjs';
import { shootModels } from './shoot.mjs';
import { pairImage } from './sheet.mjs';
import { isObserved } from './ladder.mjs';

export const judgeSchema = { type: 'object', properties: { units: { type: 'array', items: { type: 'object', properties: { key: { type: 'string' }, verdicts: { type: 'array', items: { type: 'object', properties: { item: { type: 'string', enum: ITEMS }, ok: { type: 'boolean' }, note: { type: 'string' } }, required: ['item', 'ok', 'note'] } }, fixes: itemsSchema() }, required: ['key', 'verdicts'] } } }, required: ['units'] };
const JUDGED = ['wallFinish', 'wallColor', 'window', 'floors', 'ground', 'roof', 'feature', 'sign'];

/** 건물 하나의 기준 그림: 자기 사진(가장 정면에 가까운 것) → 같은 단지·기관 건물의 사진 → 항공 사진. */
export function referenceFor(unit, record, peers, meta) {
  const own = (record.photos ?? []).filter(p => p.same === 'yes' && p.exterior === true && p.role !== 'rendering').sort((a, b) => (a.role === 'front' ? 0 : 1) - (b.role === 'front' ? 0 : 1) || Math.abs(a.angleDeg ?? 0) - Math.abs(b.angleDeg ?? 0))[0];
  if (own) return { kind: '그 건물 사진', file: join(LOOKS, safe(unit.id), own.file), angleDeg: own.angleDeg ?? 0, far: own.role === 'far' };
  const peer = peers.find(p => p.unit.id !== unit.id && p.unit.group && p.unit.group === unit.group && p.record.photos?.some(x => x.same === 'yes'));
  if (peer) { const p = peer.record.photos.find(x => x.same === 'yes'); return { kind: '같은 단지·기관 건물 사진', file: join(LOOKS, safe(peer.unit.id), p.file), angleDeg: p.angleDeg ?? 0, far: p.role === 'far', only: ['wallFinish', 'wallColor', 'window', 'ground'] }; }
  const aerial = join(LOOKS, safe(unit.id), 'aerial.jpg'); if (record.hasAerial) return { kind: '항공 사진', file: aerial, top: true, only: ['wallColor'] };
  return null;
}

const frontLength = (unit, model) => { const raw = faces(unit.made.building.ring), f = model.ops[0].args.facing === undefined ? raw[0] : frontOf(raw, model.ops[0].args.facing); return Math.round(f.length * 10) / 10; };
const promptFor = (batch) => `아래 건물마다 그림 한 장이 있다: 왼쪽은 실제 사진(또는 항공 사진), 오른쪽은 지금 만든 3D 모형이다. Read로 열어 둘을 나란히 비교한다. 찍은 각도와 빛, 나무·전선·간판에 가린 것은 무시하고 건물 자체만 본다.
항목마다 verdicts에 ok(같으면 true)와 note를 적는다. 판정할 항목만 적는다: ${JUDGED.map(n => `${n}=${ITEM_LABEL[n]}`).join(', ')}.
- wallFinish·wallColor: 벽 재료와 색이 같은가. - window: 창 모양, 한 층의 창 수. - floors: 층수. - ground: 1층(유리·점포·돌·필로티). - roof: 지붕. - sign: 간판 글자와 색. - feature: 눈에 띄는 부위(탑, 지붕 위 구조물, 돌출부, 계단, 기둥, 아치 등)가 있고 모형에 빠졌거나 다르면 false.
다르면(ok=false) fixes에 같은 항목의 고칠 값을 적는다(맞는 항목은 null). 값 형식은 항목마다 정해져 있다. feature가 다르면 feature.text에 부위를 설명하고, 종류 공통 모양으로 안 되는 부위는 extra에 부품으로 적는다: u는 정면 왼쪽 끝에서 오른쪽으로 m, y는 바닥에서 위로 m, w는 벽에서 바깥으로 m. op: bevel{at,size[가로,높이,깊이],color} rod{from,to,radius,color} ball{at,size,color} turn{at,profile[[반지름,높이],...],sides,color} loft{path,radius,color} wall{u0,u1,y0,y1,w0,w1,finish,color}. 부품은 60개 이하, 큼직하게.
사진에서 판단할 수 없는 항목은 verdicts에 넣지 않는다.
${batch.map(({ unit, pair, ref, look, only }) => `### ${unit.key} · ${unit.names[0] ?? unit.name}
그림: ${pair} (${ref.kind}) · 판정할 항목: ${only.join(', ')}
모형 정면 길이 ${frontLength(unit, unit.made.model)}m, 높이 ${unit.heightM}m, 층수 ${unit.floors}
지금 값: ${JSON.stringify(look)}`).join('\n\n')}
결과는 units 배열에 건물 key마다 하나씩.`;

/** 기록으로 맞추는 검사(5~7단계 항목): 층수와 높이가 엇갈리면 다름. */
export function ledgerCheck(unit, record) {
  const bad = [], n = record.items.floors?.value, h = unit.heightM;
  if (Number.isInteger(n) && h && (h / n < 2.2 || h / n > 7.5)) bad.push({ item: 'floors', note: `층수 ${n}과 높이 ${h}m가 엇갈린다(층당 ${(h / n).toFixed(1)}m)` });
  return bad;
}

/**
 * 한 바퀴. units: [{unit, record}] 중 기준 그림이 있는 건물을 찍고 판정해 record.items를 고친다. 반환: 고친 건물 수.
 * build(looks)는 그 look들로 모형을 다시 짓는 함수(instances)이고, looksOf(record, unit)는 record의 look이다.
 */
export async function compareRound({ targets, build, outDir, round, log = () => {} }) {
  const looks = Object.fromEntries(targets.map(({ unit, record }) => [unit.key, lookFromItems(record.items, { mapFloors: unit.floors })])), made = build(looks), shots = [];
  for (const { unit, record, ref } of targets) { const m = made.get(unit.key); if (!m) continue; shots.push({ id: unit.id, model: m.model, building: m.building, angleDeg: ref.angleDeg ?? 0, far: ref.far, top: ref.top, unit, record, ref, m }); }
  const { files, bad } = await shootModels(shots, join(outDir, 'r' + round));
  for (const b of bad) log('촬영 실패 ' + b);
  for (const t of targets) if (!files.get(t.unit.id)) t.record.compareWhy = '촬영 실패';
  const pairs = [];
  for (const s of shots) { const model = files.get(s.id); if (!model) continue; const pair = join(outDir, 'r' + round, safe(s.id) + '-pair.jpg'); await pairImage(s.ref.file, model, pair, s.ref.kind); const only = ITEMS.filter(n => JUDGED.includes(n) && s.record.items[n] && isObserved(s.record.items[n]) && (!s.ref.only || s.ref.only.includes(n))); if (!only.length) { s.record.compareWhy = '판정할 항목이 사진 기준에 없다'; continue; } pairs.push({ ...s, pair: pair.slice(LOOKS.length + 1), model, only, look: looks[s.unit.key] }); }
  let changed = 0;
  for (let i = 0; i < pairs.length; i += 3) {
    const batch = pairs.slice(i, i + 3), out = await ask({ role: 'compare', tools: ['Read'], schema: judgeSchema, prompt: promptFor(batch), label: `compare-r${round}` });
    for (const p of batch) {
      const raw = out.units?.find(u => u.key === p.unit.key), rec = p.record; if (!raw) { rec.compare = { round, error: '판정이 없다' }; continue; }
      rec.compare = { round, ref: p.ref.kind, pair: p.pair, verdicts: raw.verdicts.filter(v => p.only.includes(v.item)) };
      if (p.ref.kind === '그 건물 사진' && rec.compare.verdicts.length) {
        rec.compare.proof = comparisonProof(p.unit, p.ref, p.m.model, p.model, join(LOOKS, p.pair), rec.compare.verdicts, p.only);
      }
      for (const v of rec.compare.verdicts) { const item = rec.items[v.item]; if (!item) continue; item.compare = { round, ok: v.ok, note: v.note };
        const fix = raw.fixes?.[v.item]; if (!v.ok && fix?.value != null) { const { value, drop } = cleanItem(v.item, fix.value); if (value != null) { item.value = value; item.evidence = `대조 ${round}회차: ${v.note}`; changed++; } else item.compare.fixRejected = drop.join('; '); } }
    }
  }
  return { changed, judged: pairs.length };
}

export const wrongItems = record => ITEMS.filter(n => record.items[n]?.compare && !record.items[n].compare.ok);
