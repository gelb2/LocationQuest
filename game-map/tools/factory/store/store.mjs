// 건물 설정 저장과 발행 명령. 설계서 11.3, 12절.
// 운영: vercel env run -e production -- node game-map/tools/factory/store/store.mjs <명령> …
// 로컬 시험: DATABASE_URL=<일회용 DB> LOCATIONQUEST_LOCAL_FILES=<절대 경로> node … <명령> …
// 환경: DATABASE_URL(DB 소유자 연결), FACTORY_ACTOR(place_admin 역할이 있는 운영 계정 id), 파일은 evidenceStore()가 고른다(로컬 폴더 또는 Blob).
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import pg from 'pg';
import { evidenceStore } from '../../../../src/shared/server/evidence-store.mjs';
import { publishBuildings, rollbackBuildings, writeAutoTile, writeModel } from '../../../../src/shared/buildings/publish.mjs';
import { assertSettings, normalizeSettings } from '../../../../src/shared/buildings/contract.mjs';

const usage = `사용법: store.mjs <명령> [--city seoul] …
  put-auto --tile <조각> --file <자동 설정 .json 또는 .json.gz>   자동 설정 조각을 올리고 해시를 출력
  put-model --file <부품 모형 .json>                              부품 모형을 올리고 해시를 출력
  publish --tiles <조각,조각> [--auto <조각>=<해시>,…] [--origin pipeline|operator]
  rollback --revision <번호>
  landmark --file <명소 .json>                                    명소 하나를 등록하거나 갱신
  save --key <건물키> --base <판본> --file <설정 .json> [--origin operator|agent --call <uuid> --landmark <id> --note <글> --identity <.json>]
  status                                                          지금 발행본과 판본 수`;

const args = process.argv.slice(2);
const command = args.shift();
const option = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : fallback;
};
const need = (name) => {
  const value = option(name);
  if (value === undefined) throw new Error(`--${name}이 필요합니다\n${usage}`);
  return value;
};
const readJson = (file) => JSON.parse(file.endsWith('.gz') ? gunzipSync(readFileSync(file)).toString('utf8') : readFileSync(file, 'utf8'));

if (!command || command === '--help') { console.log(usage); process.exit(command ? 0 : 2); }
const city = option('city', 'seoul');
const store = evidenceStore();
if (!store) throw new Error('파일 저장소가 없습니다: LOCATIONQUEST_LOCAL_FILES 또는 Blob 설정이 필요합니다');
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL이 필요합니다');
const actor = process.env.FACTORY_ACTOR;
if (!actor && command !== 'status' && command !== 'put-auto' && command !== 'put-model') throw new Error('FACTORY_ACTOR가 필요합니다');
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 4 });

try {
  let out;
  if (command === 'put-auto') {
    const doc = readJson(need('file'));
    out = { hash: await writeAutoTile({ store, city, tile: need('tile'), buildings: doc.buildings ?? doc, inputs: doc.inputs ?? {} }) };
  } else if (command === 'put-model') {
    out = { hash: await writeModel({ store, city, model: readJson(need('file')) }) };
  } else if (command === 'publish') {
    const names = need('tiles').split(',').filter(Boolean);
    const given = Object.fromEntries((option('auto', '') ?? '').split(',').filter(Boolean).map((pair) => pair.split('=')));
    out = await publishBuildings({ db: pool, store, city, actor, origin: option('origin', 'pipeline'), tiles: Object.fromEntries(names.map((tile) => [tile, given[tile] ?? null])) });
  } else if (command === 'rollback') {
    out = await rollbackBuildings({ db: pool, store, city, actor, revision: Number(need('revision')) });
  } else if (command === 'landmark') {
    const l = readJson(need('file'));
    const { rows } = await pool.query('SELECT upsert_building_landmark($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,$13,$14) AS outcome',
      [actor, l.id, l.city ?? city, l.zone, l.name, l.kind, l.class, l.latitude, l.longitude, l.keys ?? [], JSON.stringify(l.identity), l.listedFrom, l.state ?? 'waiting', l.reason ?? null]);
    out = rows[0];
  } else if (command === 'save') {
    const settings = normalizeSettings(assertSettings(readJson(need('file'))));
    const identity = option('identity') ? readJson(option('identity')) : null;
    const { rows } = await pool.query('SELECT outcome, saved_version FROM save_building_settings($1,$2,$3,$4::jsonb,$5,$6,$7,$8,$9::jsonb)',
      [actor, need('key'), Number(need('base')), JSON.stringify(settings), option('origin', 'operator'), option('landmark', null), option('call', null), option('note', null), identity && JSON.stringify(identity)]);
    out = rows[0];
  } else if (command === 'status') {
    const { rows } = await pool.query(`SELECT (SELECT max(revision) FROM building_releases WHERE city = $1) AS revision,
      (SELECT count(DISTINCT building_key) FROM building_settings) AS buildings_with_settings, (SELECT count(*) FROM building_landmarks) AS landmarks`, [city]);
    out = rows[0];
  } else {
    throw new Error(usage);
  }
  console.log(JSON.stringify(out));
} finally {
  await pool.end();
}
