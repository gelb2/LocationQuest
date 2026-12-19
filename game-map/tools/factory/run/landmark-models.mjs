// 명소마다 쓸 전용 모형을 찾는다: 손으로 이끈 모형(models/json) 먼저, 없으면 기계가 만든 가장 새 모형(F/agents/landmarks/<명소>/model-N/make-out.json).
// 명단의 건물 명소는 '명소'든 '주요'든 하나라도 전용 모형이 없으면 빠진 곳으로 돌려준다. 발행(publish.mjs)과 실행기가 이 목록이 비어야 다음으로 간다.
//   node tools/factory/run/landmark-models.mjs --zone <구역>   (빠진 곳이 있으면 종료 코드 1)
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

const here = new URL('.', import.meta.url).pathname;
export const factoryDir = () => join(process.env.LQ_FACTORY_CACHE ?? process.env.FACTORY_CACHE ?? join(here, '../../../.terrain-cache'), 'seoul/factory');
const read = file => JSON.parse(file.endsWith('.gz') ? gunzipSync(readFileSync(file)) : readFileSync(file));

export function landmarkModels(zone) {
  const F = factoryDir(), raw = read(join(F, 'landmarks/list.json')), list = Array.isArray(raw) ? raw : raw.landmarks ?? raw.items ?? Object.values(raw);
  const guided = readdirSync(join(here, '../models/json')).filter(name => name.endsWith('.json')).map(name => { const text = readFileSync(join(here, '../models/json', name), 'utf8'); return { name, text, ...JSON.parse(text) }; });
  const models = guided.map(({ name, text, landmark, building }) => ({ name, text, landmark, building, by: 'guided' })), missing = [];
  for (const item of list.filter(each => each.zone === zone && ['building', 'gate'].includes(each.kind))) {
    if (guided.some(model => model.landmark === item.id)) continue;
    const folder = join(F, 'agents/landmarks', item.id), state = existsSync(join(F, 'agents/landmarks', item.id, 'state.json')) ? read(join(F, 'agents/landmarks', item.id, 'state.json')) : null;
    const rounds = existsSync(folder) ? readdirSync(folder).filter(name => /^model-\d+$/u.test(name)).sort((a, b) => Number(b.slice(6)) - Number(a.slice(6))) : [];
    const made = rounds.map(name => join(folder, name, 'make-out.json')).filter(existsSync).map(file => read(file)).find(out => Array.isArray(out.model?.ops) && out.model.ops.length >= 4);
    const building = made && (made.building ?? state?.building?.key ?? made.model.building);
    if (made && building) models.push({ name: item.id, text: JSON.stringify({ v: 1, ...made.model }), landmark: item.id, building, by: 'machine' });
    else missing.push({ id: item.id, name: item.name, why: state?.reason ?? '아직 만들지 않았다' });
  }
  return { models, missing };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const zone = process.argv[process.argv.indexOf('--zone') + 1], { models, missing } = landmarkModels(zone);
  console.log(JSON.stringify({ zone, models: models.length, missing }));
  process.exit(missing.length ? 1 : 0);
}
