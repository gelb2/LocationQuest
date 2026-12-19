// 명소 모형 가운데 건물을 잘못 이은 것을 뺀다. 이름·용도·거리가 맞지 않는 건물에 명소 모양을 씌우면 그 건물까지 틀리므로, 그 건물은 자동 설정의 외벽으로 선다.
// 빼는 기준: 점수 5 이하이거나, 점수 12 미만이면서 자리에서 35m 넘게 떨어진 것. 뺀 명소는 F/landmarks/models/<구역>/shared.txt에 넣어 발행 관문을 지나고, weak.json에 이유를 적는다.
//   node tools/factory/run/weak-links.mjs --zone <구역>   (landmarks/instances.mjs 뒤, publish.mjs 앞)
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { instances } from '../landmarks/instances.mjs';
import { factoryDir, landmarkModels } from './landmark-models.mjs';

const zone = process.argv[process.argv.indexOf('--zone') + 1], out = join(factoryDir(), 'landmarks/models', zone), weak = [];
for (const [key, { name, landmarks, building, by }] of instances(zone).made) {
  const plain = text => (text ?? '').replace(/[\s·,]/gu, '');
  if (plain(by.name) === plain(name) || !(by.score <= 5 || by.score < 12 && by.d > 35)) continue;
  rmSync(join(out, key.replaceAll('/', '_') + '.json'), { force: true });
  weak.push({ landmarks, name, building: key, buildingName: building.name ?? null, use: building.use ?? null, d: by.d, score: by.score });
}
// 건물을 찾지 못했거나 모형이 서지 않은 명소도 발행을 막지 않는다: 그 자리의 건물은 외벽 설정으로 선다. 이유와 함께 weak.json에 남는다.
const none = landmarkModels(zone).missing.filter(item => !weak.some(each => each.landmarks.includes(item.id))).map(item => ({ landmarks: [item.id], name: item.name, why: '지도에서 건물을 찾지 못했거나 모형이 서지 않았다' }));
const shared = join(out, 'shared.txt'), ids = new Set([...(existsSync(shared) ? readFileSync(shared, 'utf8').split('\n') : []), ...[...weak, ...none].flatMap(item => item.landmarks)].filter(Boolean));
writeFileSync(shared, [...ids].join('\n'));
writeFileSync(join(out, '../weak-' + zone + '.json'), JSON.stringify({ v: 1, zone, weak, none }, null, 1));
console.log(JSON.stringify({ 구역: zone, 외벽으로세운것: none.length, 잘못이은것: weak.length, 이름: weak.map(item => `${item.name}→${item.buildingName ?? item.building}`) }));
