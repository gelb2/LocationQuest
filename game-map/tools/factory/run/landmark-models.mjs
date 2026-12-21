// 명소마다 쓸 전용 모형을 찾는다: 손으로 이끈 모형(models/json) 먼저, 없으면 기계가 만든 가장 새 모형(F/agents/landmarks/<명소>/model-N/make-out.json).
// 명단의 건물 명소는 '명소'든 '주요'든 하나라도 전용 모형이 없으면 빠진 곳으로 돌려준다. 발행(publish.mjs)과 실행기가 이 목록이 비어야 다음으로 간다.
//   node tools/factory/run/landmark-models.mjs --zone <구역>   (빠진 곳이 있으면 종료 코드 1)
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { inZone } from '../landmarks/zone-items.mjs';
import { buildingKey, landmarkOwners } from '../landmarks/ownership.mjs';

const here = new URL('.', import.meta.url).pathname;
export const factoryDir = () => join(process.env.LQ_FACTORY_CACHE ?? process.env.FACTORY_CACHE ?? join(here, '../../../.terrain-cache'), 'seoul/factory');
const read = file => JSON.parse(file.endsWith('.gz') ? gunzipSync(readFileSync(file)) : readFileSync(file));

/** 건물키마다 전용 모형 하나: 손으로 이끈 모형(models/json)과 종류별 클래스의 인스턴스(F/landmarks/models/<구역>). 어느 쪽에도 없는 명소를 missing으로 돌려준다. */
export function landmarkModels(zone, { root = factoryDir(), guidedDir = join(here, '../models/json'), ownership } = {}) {
  const F = root, path = join(F, 'landmarks/list.json'), raw = read(path), list = Array.isArray(raw) ? raw : raw.landmarks ?? raw.items ?? Object.values(raw), dir = join(F, 'landmarks/models', zone);
  const load = (folder, by) => existsSync(folder) ? readdirSync(folder).filter(name => name.endsWith('.json')).map(name => { const text = readFileSync(join(folder, name), 'utf8'), { landmark, landmarks = [landmark], building } = JSON.parse(text); return { name, text, landmark, landmarks, building, by }; }) : [];
  const guided = load(guidedDir, 'guided'), own = new Set(guided.map(model => model.building)), models = [...guided, ...load(dir, 'class').filter(model => !own.has(model.building))];
  const { owners } = ownership ?? landmarkOwners(path, guidedDir);
  const done = new Set();
  for (const model of models) {
    if (!buildingKey(model.building) || !JSON.parse(model.text).ops?.length) continue;
    for (const id of model.landmarks) if (owners.get(id)?.has(model.building)) done.add(id);
  }
  // shared.txt에는 기계가 잇지 못한 번호도 들어 있었다. 모형 안에 실제로 적힌 번호만 인정한다.
  const mine = inZone(zone), missing = list.filter(item => mine(item) && ['building', 'gate'].includes(item.kind) && !done.has(item.id))
    .map(item => ({ id: item.id, name: item.name, why: '연결 기록과 일치하는 모형이 없다' }));
  return { models, missing };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const zone = process.argv[process.argv.indexOf('--zone') + 1], { models, missing } = landmarkModels(zone);
  console.log(JSON.stringify({ zone, models: models.length, missing }));
  process.exit(missing.length ? 1 : 0);
}
