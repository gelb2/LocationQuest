// 시험 입력: 실제 장부(landmarks의 dossier)에서 막힌 자료 줄을 대조표에서 읽은 값으로 채운 `시험 장부`와 빈 기존 모형 장부를 만든다.
// 실제 장부가 막힌 채로는 만들기를 부르지 않는 것이 정상이다. 이 파일은 그 뒤의 한 바퀴(만들기·찍기·판정)를 돌려 보려는 시험 전용이고,
// 시험 장부로 돈 실행은 state.json의 `dossierFrom`에 그 경로가 남는다.
// 사용: node test/fixtures.mjs --zone cheongnyangni --id cheongnyangni-peace-hall
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { loadDossier } from '../lib/ledger.mjs';
import { OUT } from '../lib/paths.mjs';
import { findLandmark, locateBuilding, usablePhotos } from '../lib/subject.mjs';
import { zoneTiles } from '../lib/loop.mjs';

const { values: o } = parseArgs({ options: { zone: { type: 'string' }, id: { type: 'string' } } });
const dossier = loadDossier(o.zone), items = [];
for (const id of o.id.split(',')) {
  const real = dossier.items.find(item => item.id === id);
  const where = locateBuilding(findLandmark(id), zoneTiles(o.zone));
  const photos = usablePhotos(id);
  const filled = real.sources.map(rec => {
    if (rec.source === 'vworld' && !('used' in rec) && !('notUsed' in rec)) {
      const v = where.facts.outline?.seen?.find(row => row[0] === 'v');
      return { ...rec, read: { outline: v?.[1], floors: where.facts.floors?.use, height: where.facts.height?.seen?.find(r => r[0] === 'v')?.[1] }, compared: { 대장층수: where.facts.floors?.seen?.find(r => r[0] === 'r')?.[1] }, used: `브이월드 행 ${v?.[2]}의 윤곽 ${v?.[1]}㎡와 층수 ${where.facts.floors?.use}를 대조표 채택값으로 쓴다(시험 장부)` };
    }
    if (rec.source === 'photos') return { ...rec, photos: photos.map(p => ({ id: p.id, step: p.step, faces: p.faces, status: 'used', seen: p.sameBuilding.seen, cues: p.sameBuilding.cues, reason: null })), used: `시험 장부: 사진 ${photos.length}장`, pending: undefined };
    return rec;
  });
  items.push({ ...real, sources: filled });
}
const dir = join(OUT, 'fixtures');
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, `dossier-${o.zone}.json`), JSON.stringify({ v: 1, fixture: true, inputs: {}, items }));
writeFileSync(join(dir, 'inventory.json'), JSON.stringify({ v: 1, fixture: true, items: [] }));
console.log(JSON.stringify({ dossier: join(dir, `dossier-${o.zone}.json`), inventory: join(dir, 'inventory.json'), landmarks: items.length }));
