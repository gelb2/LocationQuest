// 건물 설정 발행과 되돌리기. 설계서 12절. 명령(game-map/tools/factory/store)과 운영 API가 같은 함수를 부른다.
// 서버 전용: Node의 zlib·crypto를 쓰고, 저장소는 src/shared/server/evidence-store.mjs의 create/read/replace를 받는다.
import { createHash } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { canonicalJson, checkSettings, isBuildingKey, mergeSettings } from './contract.mjs';

export const MAX_TILE_BYTES = 3 * 1024 * 1024;
export const MAX_AUDIT_BYTES = 8 * 1024 * 1024;
export const MAX_CURRENT_BYTES = 200 * 1024;
const TILE = /^-?[0-9]+_-?[0-9]+$/;
const CITY = /^[a-z]+$/;
const HASH = /^[0-9a-f]{12}$/;
const RETRIES = 3;

const root = (city) => `buildings/${city}`;
const sha12 = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 12);

function assertCity(city) {
  if (typeof city !== 'string' || !CITY.test(city)) throw new Error('도시 이름이 올바르지 않습니다');
}
function assertTile(tile) {
  if (typeof tile !== 'string' || !TILE.test(tile)) throw new Error(`조각 이름이 올바르지 않습니다: ${tile}`);
}

/** 같은 내용이면 같은 바이트가 되는 gzip. 해시는 풀린 내용의 SHA-256 앞 12자. */
export function packJson(value) {
  const raw = Buffer.from(canonicalJson(value), 'utf8');
  return { raw, hash: sha12(raw), gz: gzipSync(raw, { level: 9 }) };
}

async function readJson(store, path) {
  const bytes = await store.read(path);
  return bytes ? JSON.parse(path.endsWith('.gz') ? gunzipSync(bytes).toString('utf8') : bytes.toString('utf8')) : undefined;
}

function blocked(code, message) {
  return Object.assign(new Error(message), { code });
}

async function putOnce(store, path, bytes, type) {
  if (!(await store.create(path, bytes, type))) throw new Error(`같은 이름에 다른 내용이 이미 있습니다: ${path}`);
}

/** 자동 규칙이 만든 조각의 설정을 `auto/` 파일로 올린다. 돌려주는 값이 발행에 쓰는 자동 판 해시다. */
export async function writeAutoTile({ store, city, tile, buildings, inputs = {} }) {
  assertCity(city); assertTile(tile);
  for (const key of Object.keys(buildings)) if (!isBuildingKey(key)) throw new Error(`건물키가 올바르지 않습니다: ${key}`);
  const sorted = Object.fromEntries(Object.keys(buildings).sort().map((key) => [key, buildings[key]]));
  const packed = packJson({ v: 1, tile, inputs, buildings: sorted });
  if (packed.raw.length > MAX_TILE_BYTES) throw new Error(`자동 설정 조각이 3MB를 넘습니다: ${tile}`);
  await putOnce(store, `${root(city)}/auto/${tile}-${packed.hash}.json.gz`, packed.gz, 'application/gzip');
  return packed.hash;
}

/**
 * 조각의 대조표와 검증 결과(1.3과 1.9)를 운영자만 읽는 `audit/` 파일로 올린다(1.15). 돌려주는 값이 발행에 쓰는 audit 판 해시다.
 * 풀었을 때 8MB 이하여야 한다.
 */
export async function writeAuditTile({ store, city, tile, buildings, inputs = {} }) {
  assertCity(city); assertTile(tile);
  for (const key of Object.keys(buildings)) if (!isBuildingKey(key)) throw new Error(`건물키가 올바르지 않습니다: ${key}`);
  const sorted = Object.fromEntries(Object.keys(buildings).sort().map((key) => [key, buildings[key]]));
  const packed = packJson({ v: 1, tile, inputs, buildings: sorted });
  if (packed.raw.length > MAX_AUDIT_BYTES) throw new Error(`audit 조각이 8MB를 넘습니다: ${tile} (${packed.raw.length}바이트)`);
  await putOnce(store, `${root(city)}/audit/${tile}-${packed.hash}.json.gz`, packed.gz, 'application/gzip');
  return packed.hash;
}

/** 모형 파일(1.7)을 해시 이름으로 올린다. */
export async function writeModel({ store, city, model }) {
  assertCity(city);
  const packed = packJson(model);
  if (packed.raw.length > 512 * 1024) throw new Error('부품 모형이 512KB를 넘습니다');
  await putOnce(store, `${root(city)}/models/${packed.hash}.json.gz`, packed.gz, 'application/gzip');
  return packed.hash;
}

async function latestRelease(db, city) {
  const { rows } = await db.query('SELECT revision, manifest FROM building_releases WHERE city = $1 ORDER BY revision DESC LIMIT 1', [city]);
  return rows[0] ?? null;
}

// 조각 하나: 자동 파일과 DB의 가장 최근 덮어쓰기를 합쳐 올린다.
async function mergedTile({ db, store, city, tile, autoHash }) {
  if (!HASH.test(autoHash ?? '')) throw blocked('AUTO_MISSING', `${tile}: 자동 설정 판이 없습니다`);
  const auto = await readJson(store, `${root(city)}/auto/${tile}-${autoHash}.json.gz`);
  if (!auto) throw blocked('AUTO_MISSING', `${tile}: 자동 설정 파일 ${autoHash}이 저장소에 없습니다`);
  const keys = Object.keys(auto.buildings);
  const overrides = new Map();
  for (let at = 0; at < keys.length; at += 5000) {
    const { rows } = await db.query(
      `SELECT DISTINCT ON (building_key) building_key, settings FROM building_settings
       WHERE city = $1 AND building_key = ANY($2::text[]) ORDER BY building_key, version DESC`,
      [city, keys.slice(at, at + 5000)],
    );
    for (const row of rows) overrides.set(row.building_key, row.settings);
  }
  const buildings = {};
  for (const key of keys.sort()) {
    const override = overrides.get(key);
    if (!override) { buildings[key] = auto.buildings[key]; continue; }
    const merged = mergeSettings(auto.buildings[key], override);
    const result = checkSettings(merged);
    if (!result.ok) throw blocked('MERGED_INVALID', `${tile} ${key}: 합친 설정이 올바르지 않습니다 (${result.errors[0].path} ${result.errors[0].code})`);
    buildings[key] = { ...merged, o: 1 };
  }
  const packed = packJson({ v: 1, tile, inputs: { auto: autoHash, overrides: overrides.size }, buildings });
  if (packed.raw.length > MAX_TILE_BYTES) throw blocked('TILE_TOO_LARGE', `${tile}: 발행 조각이 3MB를 넘습니다`);
  await putOnce(store, `${root(city)}/tiles/${tile}-${packed.hash}.json.gz`, packed.gz, 'application/gzip');
  return { hash: packed.hash, overrides: overrides.size, buildings: keys.length, keys };
}

/**
 * 운영자가 고친 건물만 담은 조각 파일. 지도는 배포 파일에 이 값을 겹쳐 읽는다(game-map/src/mapped/building-settings.js).
 * 조각은 저장할 때 적은 이름이나 자동 설정 판의 건물 목록(`keys`)으로 찾는다. 저장한 값 그대로 담으므로 자동 설정 판이 없는 조각도 올릴 수 있다. 고친 건물이 없으면 null.
 */
async function editedTile({ db, store, city, tile, keys }) {
  const { rows } = await db.query(
    `SELECT building_key, settings FROM (
       SELECT DISTINCT ON (building_key) building_key, settings, origin, identity FROM building_settings
       WHERE city = $1 ORDER BY building_key, version DESC) latest
     WHERE (identity ->> 'tile' = $2 OR building_key = ANY($3::text[])) AND origin IN ('operator', 'restore') ORDER BY building_key`, [city, tile, keys]);
  const buildings = Object.fromEntries(rows.filter(({ settings }) => Object.keys(settings).some((key) => key !== 'v'))
    .map((row) => [row.building_key, row.settings]));
  if (!Object.keys(buildings).length) return null;
  const packed = packJson({ v: 1, tile, buildings });
  if (packed.raw.length > MAX_TILE_BYTES) throw blocked('TILE_TOO_LARGE', `${tile}: 고친 건물 파일이 3MB를 넘습니다`);
  await putOnce(store, `${root(city)}/edits/${tile}-${packed.hash}.json.gz`, packed.gz, 'application/gzip');
  return packed.hash;
}

/** 지도가 첫 로딩에 한 번 받는 고친 조각 목록. 발행본이 없으면 빈 목록이다. */
export function editsOf(city, current) {
  return { v: 1, city, revision: current?.revision ?? 0, edits: current?.edits ?? {} };
}

function currentOf(city, revision, manifest) {
  const body = { v: 1, city, revision, tiles: manifest.tiles, edits: manifest.edits ?? {} };
  const text = canonicalJson(body);
  if (Buffer.byteLength(text) > MAX_CURRENT_BYTES) throw new Error('current.json이 200KB를 넘습니다');
  return Buffer.from(text, 'utf8');
}

// 방문자가 보는 `current.json`을 DB의 가장 최근 발행본에 맞춘다. 그사이 더 새 발행이 생기면 다시 맞춘다.
async function pointCurrent({ db, store, city }) {
  for (let round = 0; round < 6; round += 1) {
    const latest = await latestRelease(db, city);
    if (!latest) return null;
    const bytes = currentOf(city, latest.revision, latest.manifest);
    await store.create(`${root(city)}/releases/${latest.revision}.json`, bytes, 'application/json');
    await store.replace(`${root(city)}/current.json`, bytes, 'application/json');
    const after = await latestRelease(db, city);
    if (after.revision === latest.revision) return latest.revision;
  }
  throw new Error('current.json이 계속 바뀌어 맞추지 못했습니다');
}

/**
 * 발행. `tiles`는 조각 이름 배열이거나 `{조각: 새 자동 판 해시}`. 배열이면 지금 발행본의 자동 판으로 덮어쓰기만 다시 합친다.
 * 자동 판이 없는 조각은 고친 건물 파일만 올린다.
 * `audit`은 `{조각: audit 판 해시}`로, 주면 발행 목록의 `audit`에 넣고 안 준 조각은 지금 판을 그대로 둔다.
 * 같은 때에 다른 발행이 끼면 처음부터 다시 한다(최대 3번).
 */
export async function publishBuildings({ db, store, city, actor, origin = 'operator', tiles, audit = {} }) {
  assertCity(city);
  const wanted = Array.isArray(tiles) ? Object.fromEntries(tiles.map((tile) => [tile, null])) : { ...tiles };
  for (const tile of Object.keys(wanted)) assertTile(tile);
  for (const [tile, hash] of Object.entries(audit)) { assertTile(tile); if (!HASH.test(hash)) throw new Error(`${tile}: audit 판 해시가 올바르지 않습니다`); }
  if (Object.keys(wanted).length === 0) throw new Error('발행할 조각이 없습니다');
  for (let attempt = 1; attempt <= RETRIES; attempt += 1) {
    const current = await latestRelease(db, city);
    const base = current?.manifest ?? { v: 1, city, tiles: {}, auto: {} };
    const manifest = { v: 1, city, tiles: { ...base.tiles }, auto: { ...base.auto }, edits: { ...base.edits } };
    if (base.audit || Object.keys(audit).length) manifest.audit = { ...base.audit, ...audit };
    const changed = {};
    for (const [tile, given] of Object.entries(wanted)) {
      const autoHash = given ?? base.auto?.[tile];
      const { keys, ...made } = autoHash ? await mergedTile({ db, store, city, tile, autoHash }) : { hash: null, overrides: 0, buildings: 0, keys: [] };
      if (autoHash) {
        manifest.tiles[tile] = made.hash;
        manifest.auto[tile] = autoHash;
      }
      const edits = await editedTile({ db, store, city, tile, keys });
      if (edits) manifest.edits[tile] = edits; else delete manifest.edits[tile];
      changed[tile] = made;
    }
    const { rows } = await db.query('SELECT outcome, release_revision FROM publish_building_release($1, $2, $3::jsonb, $4, $5)',
      [actor, city, JSON.stringify(manifest), current?.revision ?? null, origin]);
    const { outcome, release_revision: revision } = rows[0];
    if (outcome === 'conflict') continue;
    if (outcome !== 'published') { const error = new Error(`발행이 거절되었습니다: ${outcome}`); error.code = outcome; throw error; }
    await pointCurrent({ db, store, city });
    return { revision, attempt, changed };
  }
  const error = new Error('다른 발행과 계속 겹쳤습니다');
  error.code = 'RELEASE_CHANGED';
  throw error;
}

/** 옛 발행본의 목록으로 새 발행본을 만든다. */
export async function rollbackBuildings({ db, store, city, actor, revision }) {
  assertCity(city);
  for (let attempt = 1; attempt <= RETRIES; attempt += 1) {
    const { rows } = await db.query('SELECT manifest FROM building_releases WHERE city = $1 AND revision = $2', [city, revision]);
    if (!rows[0]) { const error = new Error(`발행본 ${revision}이 없습니다`); error.code = 'not_found'; throw error; }
    const current = await latestRelease(db, city);
    const result = await db.query('SELECT outcome, release_revision FROM publish_building_release($1, $2, $3::jsonb, $4, $5)',
      [actor, city, JSON.stringify(rows[0].manifest), current?.revision ?? null, 'rollback']);
    const { outcome, release_revision: made } = result.rows[0];
    if (outcome === 'conflict') continue;
    if (outcome !== 'published') { const error = new Error(`되돌리기가 거절되었습니다: ${outcome}`); error.code = outcome; throw error; }
    await pointCurrent({ db, store, city });
    return { revision: made, attempt };
  }
  const error = new Error('다른 발행과 계속 겹쳤습니다');
  error.code = 'RELEASE_CHANGED';
  throw error;
}
