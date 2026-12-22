// 정본: [명소 잇기](../../../../design/landmarks/CHEONGNYANGNI-CANON.md#명소-잇기)
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildingKey } from './ownership.mjs';

// 이전 실행의 파일이 다음 발행에 섞이지 않게 한다. 전 구역 판정과 링크 기록을 함께 교체한다.
export function writeModels(root, zone, models, shared, links) {
  if (!/^[a-z0-9-]+$/u.test(zone) || links.zone !== zone || links.lost.length || links.wrong.length ||
      links.made.length !== models.size || new Set(links.made.map(row => row.key)).size !== models.size ||
      links.made.some(row => !models.has(row.key))) throw Error('명소 연결과 모형 불일치');
  mkdirSync(root, { recursive: true });
  const folder = mkdtempSync(join(root, '.' + zone + '-')), path = join(root, zone);
  const file = join(root, 'links-' + zone + '.json');
  const candidate = join(folder, 'models'), receipt = join(folder, 'links.json');
  let moved = false, placed = false, before, keep = false;
  try {
    mkdirSync(candidate);
    for (const [key, model] of models) {
      if (!buildingKey(key) || key !== model.building) throw Error('잘못된 건물 번호 ' + key);
      writeFileSync(join(candidate, key.replaceAll('/', '_') + '.json'), JSON.stringify(model), { flag: 'wx' });
    }
    writeFileSync(join(candidate, 'shared.txt'), shared.map(([, , id]) => id).join('\n'));
    writeFileSync(receipt, JSON.stringify(links, null, 1));
    if (existsSync(path) || existsSync(file)) {
      const history = join(root, 'before');
      mkdirSync(history, { recursive: true });
      before = mkdtempSync(join(history, zone + '-'));
    }
    if (existsSync(path)) { renameSync(path, join(before, zone)); moved = true; }
    if (existsSync(file)) renameSync(file, join(before, 'links.json'));
    renameSync(candidate, path);
    placed = true;
    renameSync(receipt, file);
  } catch (error) {
    try {
      if (placed) renameSync(path, candidate);
      if (moved) renameSync(join(before, zone), path);
      if (before && existsSync(join(before, 'links.json'))) renameSync(join(before, 'links.json'), file);
      if (before) rmSync(before, { recursive: true, force: true });
    } catch (failure) {
      keep = true;
      throw new AggregateError([error, failure], '이전 모형과 작업본 보존 ' + folder);
    }
    throw error;
  } finally {
    if (!keep) rmSync(folder, { recursive: true, force: true });
  }
}
