// 부품 모형 한 건물을 지도 자료 옆 설정 파일로 싣는다: public/cities/seoul/buildings/ 의 current.json, tiles/<조각>-<해시>.json.gz, models/<해시>.json.gz.
// 운영에서는 이 폴더가 지도 저장소(R2)로 올라가 지도가 /game-map/cities/seoul/buildings/ 에서 읽는다(scripts/upload-map-store.mjs).
//   node tools/factory/mapuse/publish-model.mjs <모형 JSON> <조각> <건물키>
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';

const [modelFile, tile, key] = process.argv.slice(2);
const out = new URL('../../../public/cities/seoul/buildings/', import.meta.url), sha = text => createHash('sha256').update(text).digest('hex').slice(0, 12);
mkdirSync(new URL('tiles/', out), { recursive: true });
mkdirSync(new URL('models/', out), { recursive: true });
const modelText = readFileSync(modelFile, 'utf8'), model = JSON.parse(modelText);
if (model.v !== 1 || !Array.isArray(model.ops)) throw new Error('부품 모형 형식이 아닙니다.');
const modelHash = sha(modelText);
writeFileSync(new URL(`models/${modelHash}.json.gz`, out), gzipSync(modelText, { level: 9 }));
const currentFile = new URL('current.json', out);
const current = existsSync(currentFile) ? JSON.parse(readFileSync(currentFile)) : { v: 1, city: 'seoul', revision: 0, tiles: {} };
// 이전 설정 조각이 있으면 그 건물들 위에 더한다.
let buildings = {};
if (current.tiles[tile]) buildings = JSON.parse(gunzipSync(readFileSync(new URL(`tiles/${tile}-${current.tiles[tile]}.json.gz`, out)))).buildings;
buildings[key] = { v: 1, model: { id: 'parts:' + modelHash } };
const body = JSON.stringify({ v: 1, tile, inputs: {}, buildings }), hash = sha(body);
writeFileSync(new URL(`tiles/${tile}-${hash}.json.gz`, out), gzipSync(body, { level: 9 }));
current.tiles[tile] = hash;
// 모형만 있는 설정은 새 마감 목록을 읽지 않게 한다: 다른 건물의 마감은 그대로다.
current.finishes = false;
current.revision = (current.revision ?? 0) + 1;
writeFileSync(currentFile, JSON.stringify(current));
console.log('모형', modelHash, '조각', tile, hash, '건물', key);
