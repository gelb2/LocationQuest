// 남산 조각의 설정을 교정에서 뽑은 것(namsan-settings.mjs) 대신 shape가 facts에서 낸 설정으로 바꿔 지도 자료 옆 buildings/에 둔다.
// shape 파일이 없는 조각은 이전 설정을 그대로 둔다. 사용: node tools/factory/mapuse/namsan-from-shape.mjs
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const shape = process.env.HOME + '/Git/ProjectGameDev-Hub/LocationQuest/game-map/.terrain-cache/seoul/factory/shape/';
const out = new URL('../../../public/cities/seoul/buildings/', import.meta.url);
const current = JSON.parse(readFileSync(new URL('current.json', out)));
const replaced = [], kept = [];
for (const id of Object.keys(current.tiles)) {
  const file = shape + id + '.json.gz';
  if (!existsSync(file)) { kept.push(id); continue; }
  const hash = createHash('sha256').update(gunzipSync(readFileSync(file))).digest('hex').slice(0, 12);
  rmSync(new URL(`tiles/${id}-${current.tiles[id]}.json.gz`, out), { force: true });
  copyFileSync(file, new URL(`tiles/${id}-${hash}.json.gz`, out));
  current.tiles[id] = hash;
  replaced.push(id);
}
writeFileSync(new URL('current.json', out), JSON.stringify(current));
console.log('shape 설정으로 바꾼 조각', replaced.join(' '), '| 교정에서 뽑은 설정을 둔 조각', kept.join(' '));
