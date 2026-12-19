// 설계 22절 다시 검증 일감 하나(run의 `--recheck=<일감 파일>`): 정본 대조(revive 장부의 높이·층수·윤곽 결과) → 사진 대조(지금 지도가 그리는 모습을 사진과 같은 방향으로 찍어 판정) → 광주 비교.
// 결과는 F/agents/recheck/<일감 번호>.json = {"steps": {"정본 대조": {ok, detail}, "사진 대조": …, "광주 비교": …}, "parts": [{part, ok, why}]}.
// 부위 판정은 판정 호출의 항목(rubric 아홉 id)을 설계 1.7의 열한 부위로 옮긴 것이다. 그대로·고쳐서·새로는 run이 부위에서 정한다.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadInventory } from './existing.mjs';
import { writeAutoPub } from './localpub.mjs';
import { publicRoot } from './capture.mjs';
import { OUT } from './paths.mjs';
import { PART_NAMES } from './prompts.mjs';
import { loadList, locateBuilding, usablePhotos } from './subject.mjs';
import { checkExisting, zoneTiles } from './loop.mjs';

/** 판정 항목 id → 그 항목이 틀렸을 때 틀린 것으로 세는 부위. */
export const PARTS_OF_ITEM = {
  identity: PART_NAMES, form: ['벽 몸통', '특징 부위'], proportion: ['벽 몸통', '지붕'], windows: ['창틀', '벽 몸통'], materials: ['벽 몸통', '기단'],
  ground: ['1층', '기단', '문과 차양'], roof: ['지붕', '옥상 설비', '처마와 파라펫'], signs: ['간판'], surroundings: ['배관과 실외기'], direction: [],
};

const done = (job, body) => {
  const dir = join(OUT, 'recheck');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${job.id}.json`);
  writeFileSync(file, JSON.stringify(body, null, 1));
  return file;
};

/** 일감 하나를 돌린다. 돌려주는 값: 쓴 파일 경로와 본문. */
export async function recheck({ config, job, budget }) {
  const inventory = loadInventory();
  const entry = inventory?.items.find(item => (job.key && item.keys.includes(job.key)) || item.names.includes(job.name));
  const steps = { '정본 대조': { ok: null, detail: '장부에 이 모형이 없다' }, '사진 대조': { ok: null, detail: '' }, '광주 비교': { ok: null, detail: 'baseline의 광주 비교 그림이 이 건물에 연결되지 않았다(같은 종류의 광주 건물과 같은 거리·화각으로 놓는 그림)' } };
  if (entry) {
    const verdict = String(entry.verdict ?? '');
    steps['정본 대조'] = { ok: !/틀림|불일치|어긋/.test(verdict + (entry.reason ?? '')), detail: `${entry.reason ?? verdict} (모형 높이 ${entry.modelHeights ? JSON.stringify(entry.modelHeights) : '없음'}, 대조표 ${entry.facts ? JSON.stringify(Object.values(entry.facts)[0]) : '없음'})` };
  }
  // 이 건물의 명소 항목과 사진
  const list = loadList(), landmark = list.find(item => (job.key && item.keys?.includes(job.key)) || item.name === job.name);
  const parts = [], waiting = why => { steps['사진 대조'] = { ok: null, detail: why }; parts.push({ part: '(전체)', ok: null, why }); };
  if (!landmark) { waiting('명단에 이 건물이 없어 사진 장부를 찾지 못했다(사진 없음)'); return { file: done(job, { steps, parts, waiting: true }), waiting: true }; }
  const photos = usablePhotos(landmark.id);
  if (!photos.length) { waiting('쓸 수 있는 사진이 없다(사진 없음 대기열)'); return { file: done(job, { steps, parts, waiting: true }), waiting: true }; }
  const zone = job.zone ?? landmark.zone;
  let tiles;
  try { tiles = zoneTiles(zone); } catch { waiting(`구역 ${zone}의 조각 목록이 없다`); return { file: done(job, { steps, parts, waiting: true }), waiting: true }; }
  const where = locateBuilding(landmark, tiles);
  if (!where) { waiting('대조표에서 건물을 찾지 못했다'); return { file: done(job, { steps, parts, waiting: true }), waiting: true }; }
  const index = join(publicRoot(), 'game-map/cities/seoul/tiles/index.json');
  if (!existsSync(index) || !JSON.parse(readFileSync(index, 'utf8')).tiles?.[where.tile]) { waiting(`찍는 지도 빌드에 조각 ${where.tile}이 없다`); return { file: done(job, { steps, parts, waiting: true }), waiting: true }; }
  const autoPub = await writeAutoPub(zone, tiles);
  const checked = await checkExisting({ config, zone, id: landmark.id, entry: landmark, where, photos, autoPub, budget, limits: config.limits });
  if (checked.stop) { waiting(`사진 대조 호출이 끝나지 않았다: ${checked.error.message}`); return { file: done(job, { steps, parts, waiting: true, error: checked.error.kind }), waiting: true, error: checked.error }; }
  const wrong = new Set((checked.wrong ?? []).flatMap(item => PARTS_OF_ITEM[item] ?? []));
  steps['사진 대조'] = { ok: !checked.wrong.length, detail: `열 항목 가운데 틀린 것 ${checked.wrong.length}개${checked.wrong.length ? `(${checked.wrong.join(', ')})` : ''}${checked.cameraGuess ? ' · 사진 방위를 몰라 방위 항목은 뺐다' : ''} · 비교 그림 ${checked.compare}` };
  for (const part of PART_NAMES) parts.push({ part, ok: !wrong.has(part), why: wrong.has(part) ? checked.feedback.filter(f => (PARTS_OF_ITEM[f.item] ?? []).includes(part)).map(f => `${f.item}: ${f.change || f.ours}`).join(' / ') : '' });
  return { file: done(job, { steps, parts, verdictFromParts: checked.verdict, judge: checked.judge, compare: checked.compare }), verdict: checked.verdict };
}
