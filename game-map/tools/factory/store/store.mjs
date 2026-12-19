#!/usr/bin/env node
// 서울 건물 제작기의 결과를 서버(DB와 파일 저장소)에 적는 명령. 설계서 11·12절. 실행기(run)가 구역을 끝낸 뒤 부른다.
//   node game-map/tools/factory/store/store.mjs <명령> [--zone <구역>] [--tiles <조각,조각>] [--dry]
// 명령: landmarks(명소 명단) · zone-results(단계 결과와 자료별 읽은 행) · audit(조각 대조표 파일) · put-auto(자동 설정 파일 하나) · put-model(부품 모형 파일 하나, --file) · save(건물 하나의 덮어쓰기 설정, --key --base <지금 판본> --file [--origin operator|agent --call --landmark --note --identity]) · publish(자동 설정과 대조표를 올려 발행) · rollback(옛 발행본으로 되돌리기, --revision) · use(실제 그린 방법) · status(지금 발행 번호)
// 환경: DATABASE_URL(DB 소유자 연결), FACTORY_ACTOR(장소 관리자 계정 uuid), 저장소는 LOCATIONQUEST_LOCAL_FILES(폴더) 또는 Vercel Blob 설정.
// 운영 DB에는 `vercel env run -e production -- node …`로 같은 명령을 부른다(11.3).
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import pg from 'pg';
import { assertSettings, isBuildingKey, normalizeSettings } from '../../../../src/shared/buildings/contract.mjs';
import { publishBuildings, rollbackBuildings, writeAuditTile, writeAutoTile, writeModel } from '../../../../src/shared/buildings/publish.mjs';
import { evidenceStore, localStore } from '../../../../src/shared/server/evidence-store.mjs';

const CITY = 'seoul';
const stateOf = { 통과: 'pass', 실패: 'fail', 대기: 'waiting' };
const classOf = { 명소: 'landmark', 주요: 'major' };
const kinds = new Set(['building', 'gate', 'bridge', 'park', 'site', 'statue']);

/** 원천 캐시의 서울 제작기 폴더. 작업 사본에서 불러도 기준 저장소의 것을 쓴다. */
export function factoryRoot() {
  if (process.env.FACTORY_ROOT) return resolve(process.env.FACTORY_ROOT);
  const common = execFileSync('git', ['rev-parse', '--git-common-dir'], { encoding: 'utf8' }).trim();
  return join(resolve(common, '..'), 'game-map/.terrain-cache/seoul/factory');
}

const readJson = (path) => JSON.parse(path.endsWith('.gz') ? gunzipSync(readFileSync(path)).toString('utf8') : readFileSync(path, 'utf8'));

/** 실행기의 run 번호(글자)에서 DB의 run uuid를 만든다. 같은 글자면 같은 uuid라 다시 불러도 덮어쓴다. */
export function runUuid(text) {
  const bytes = createHash('sha1').update('factory-run:' + text).digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const AUDIT_ITEMS = ['floors', 'height', 'roof', 'use', 'structure', 'approved', 'name', 'address', 'entrance', 'outline'];

/** 1.3의 건물 줄에서 화면과 검수가 읽는 항목만 남긴다. 긴 이유 글은 줄이고 자료 줄은 항목마다 여섯 개까지 둔다. */
export function auditEntry(fact, verify) {
  const entry = {};
  for (const item of AUDIT_ITEMS) {
    const field = fact[item];
    if (!field || typeof field !== 'object') continue;
    const kept = { use: field.use, from: field.from };
    if (field.material !== undefined) kept.material = field.material;
    if (field.differs !== undefined) kept.differs = field.differs;
    if (field.down !== undefined) kept.down = field.down;
    kept.seen = (field.seen ?? []).slice(0, 6).map((line) => (line.length > 3 ? [...line.slice(0, 3), String(line[3]).slice(0, 120)] : line));
    entry[item] = kept;
  }
  if (fact.id) entry.id = fact.id;
  if (Array.isArray(fact.empty) && fact.empty.length) entry.empty = fact.empty;
  if (verify) entry.verify = verify;
  return entry;
}

export function auditBuildings(root, tile) {
  const factsPath = join(root, 'facts', `${tile}.json.gz`);
  if (!existsSync(factsPath)) throw new Error(`${tile}: 대조표 파일이 없습니다`);
  const facts = readJson(factsPath);
  const verifyPath = join(root, 'verify', `${tile}.json.gz`);
  const verify = existsSync(verifyPath) ? readJson(verifyPath).buildings ?? {} : {};
  const buildings = {};
  for (const [key, fact] of Object.entries(facts.buildings ?? {})) if (isBuildingKey(key)) buildings[key] = auditEntry(fact, verify[key]);
  return { buildings, inputs: { facts: createHash('sha256').update(readFileSync(factsPath)).digest('hex').slice(0, 12) }, sources: facts.sources };
}

function openStore() {
  if (process.env.LOCATIONQUEST_LOCAL_FILES) return localStore(process.env.LOCATIONQUEST_LOCAL_FILES);
  const store = evidenceStore();
  if (!store) throw new Error('파일 저장소 설정이 없습니다');
  return store;
}

function arg(argv, name) {
  const at = argv.indexOf('--' + name);
  return at >= 0 ? argv[at + 1] : undefined;
}

function tilesOf(argv, root) {
  const given = arg(argv, 'tiles');
  if (given) return given.split(',').filter(Boolean);
  const zone = arg(argv, 'zone');
  if (!zone) throw new Error('--zone 또는 --tiles가 필요합니다');
  const db = new DatabaseSync(join(root, 'run/state.sqlite'), { readOnly: true });
  try { return db.prepare('SELECT DISTINCT tile FROM buildings WHERE zone = ? AND tile IS NOT NULL ORDER BY tile').all(zone).map((row) => row.tile); } finally { db.close(); }
}

async function landmarks(pool, argv, root) {
  const actor = process.env.FACTORY_ACTOR;
  if (!actor) throw new Error('FACTORY_ACTOR가 필요합니다');
  const zone = arg(argv, 'zone');
  const list = readJson(join(root, 'landmarks/list.json')).items.filter((item) => !zone || item.zone === zone);
  let done = 0; const skipped = [];
  // The tile of each building key, from the run's building list: the editor needs it to read the automatic settings and the comparison table.
  const tileOf = new Map();
  const state = new DatabaseSync(join(root, 'run/state.sqlite'), { readOnly: true });
  try { for (const row of state.prepare('SELECT key, tile FROM buildings WHERE tile IS NOT NULL').all()) tileOf.set(row.key, row.tile); } finally { state.close(); }
  for (const item of list) {
    const keys = (item.keys ?? []).filter(isBuildingKey);
    if (!/^[a-z0-9-]{3,80}$/.test(item.id) || !kinds.has(item.kind) || !classOf[item.class] || !item.name || item.name.length > 80) { skipped.push(item.id); continue; }
    const identity = { names: item.names ?? {}, rosterKey: item.rosterKey ?? null, rank: item.rank ?? null, tile: keys.map((key) => tileOf.get(key)).find(Boolean) ?? null };
    const { rows } = await pool.query('SELECT upsert_building_landmark($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12, $13, $14) AS outcome',
      [actor, item.id, CITY, item.zone, item.name, item.kind, classOf[item.class], item.lat, item.lon, keys, JSON.stringify(identity), item.listedFrom ?? [], 'waiting', null]);
    if (rows[0].outcome !== 'saved' && rows[0].outcome !== 'created' && rows[0].outcome !== 'updated') skipped.push(`${item.id}:${rows[0].outcome}`); else done += 1;
  }
  return { landmarks: done, skipped: skipped.length, skippedFirst: skipped.slice(0, 5) };
}

/** state.sqlite의 마지막 실행 하나를 DB에 옮긴다: 단계 결과(안 함은 줄이 없음)와 자료별 읽은 행. */
async function zoneResults(pool, argv, root) {
  const zone = arg(argv, 'zone');
  if (!zone) throw new Error('--zone이 필요합니다');
  const db = new DatabaseSync(join(root, 'run/state.sqlite'), { readOnly: true });
  try {
    const run = db.prepare('SELECT run_id FROM runs WHERE zone = ? ORDER BY started DESC LIMIT 1').get(zone);
    if (!run) throw new Error(`${zone}: 실행 기록이 없습니다`);
    const id = runUuid(run.run_id);
    let results = 0, sources = 0;
    for (const row of db.prepare('SELECT stage, check_id, result, value, evidence FROM stage_results WHERE run_id = ? AND zone = ?').all(run.run_id, zone)) {
      if (!stateOf[row.result]) continue;
      let evidence = null; try { evidence = row.evidence ? JSON.parse(row.evidence) : null; } catch { evidence = row.evidence; }
      await pool.query('SELECT record_building_zone_result($1, $2, $3, $4, $5, $6::jsonb)', [id, zone, row.stage, row.check_id, stateOf[row.result], JSON.stringify({ value: row.value ?? '', ...(evidence ? { evidence: typeof evidence === 'string' ? evidence : JSON.stringify(evidence).slice(0, 400) } : {}) })]);
      results += 1;
    }
    const adopted = new Map();
    for (const row of db.prepare('SELECT source, layer, rows_read, in_zone, values_adopted FROM source_use WHERE run_id = ?').all(run.run_id)) {
      await pool.query('SELECT record_building_source_use($1, $2, $3, $4, $5, $6, $7, $8)', [id, zone, row.source, row.layer || '전체', row.rows_read, row.in_zone, row.values_adopted, 0]);
      adopted.set(row.source, true); sources += 1;
    }
    return { zone, run: run.run_id, runUuid: id, results, sources };
  } finally { db.close(); }
}

async function audit(argv, root) {
  const store = openStore();
  const out = {};
  for (const tile of tilesOf(argv, root)) {
    const made = auditBuildings(root, tile);
    out[tile] = await writeAuditTile({ store, city: CITY, tile, buildings: made.buildings, inputs: made.inputs });
  }
  return { audit: out };
}

/** `--auto <조각>=<해시>` 쌍. 준 조각은 그 자동 판으로 발행하고, 안 준 조각은 모양 결정 파일(shape)에서 올린다. */
function givenAuto(argv) {
  const out = {};
  argv.forEach((word, at) => { if (word === '--auto') { const [tile, hash] = String(argv[at + 1]).split('='); out[tile] = hash; } });
  return out;
}

async function putAuto(argv) {
  const tile = arg(argv, 'tile'), file = arg(argv, 'file');
  if (!tile || !file) throw new Error('--tile과 --file이 필요합니다');
  const data = readJson(resolve(file));
  return { hash: await writeAutoTile({ store: openStore(), city: CITY, tile, buildings: data.buildings, inputs: data.inputs ?? {} }) };
}

/** 부품 모형(1.7)을 해시 이름으로 올린다. 나온 해시를 건물 설정의 모형 칸에 적는다. */
async function putModel(argv) {
  const file = arg(argv, 'file');
  if (!file) throw new Error('--file이 필요합니다');
  return { hash: await writeModel({ store: openStore(), city: CITY, model: readJson(resolve(file)) }) };
}

/** 건물 하나의 덮어쓰기 설정을 새 판본으로 적는다. `--base`가 지금 판본과 다르면 DB가 conflict로 답하고 적지 않는다. */
async function save(pool, argv) {
  const actor = process.env.FACTORY_ACTOR, key = arg(argv, 'key'), base = Number(arg(argv, 'base')), file = arg(argv, 'file');
  if (!actor) throw new Error('FACTORY_ACTOR가 필요합니다');
  if (!key || !file || !Number.isInteger(base)) throw new Error('--key, --base, --file이 필요합니다');
  const settings = normalizeSettings(assertSettings(readJson(resolve(file)))), identity = arg(argv, 'identity');
  const { rows } = await pool.query('SELECT outcome, saved_version FROM save_building_settings($1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9::jsonb)',
    [actor, key, base, JSON.stringify(settings), arg(argv, 'origin') ?? 'operator', arg(argv, 'landmark') ?? null, arg(argv, 'call') ?? null, arg(argv, 'note') ?? null, identity ? JSON.stringify(readJson(resolve(identity))) : null]);
  return { outcome: rows[0].outcome, version: rows[0].saved_version };
}

async function rollback(pool, argv) {
  const actor = process.env.FACTORY_ACTOR, revision = Number(arg(argv, 'revision'));
  if (!actor) throw new Error('FACTORY_ACTOR가 필요합니다');
  if (!Number.isInteger(revision)) throw new Error('--revision이 필요합니다');
  return rollbackBuildings({ db: pool, store: openStore(), city: CITY, actor, revision });
}

async function status(pool) {
  const { rows } = await pool.query('SELECT revision, manifest FROM building_releases WHERE city = $1 ORDER BY revision DESC LIMIT 1', [CITY]);
  return rows[0] ? { revision: rows[0].revision, tiles: Object.keys(rows[0].manifest.tiles ?? {}).length, audit: Object.keys(rows[0].manifest.audit ?? {}).length } : { revision: null };
}

async function publish(pool, argv, root) {
  const actor = process.env.FACTORY_ACTOR;
  if (!actor) throw new Error('FACTORY_ACTOR가 필요합니다');
  const store = openStore();
  const tiles = {}, auditHashes = {}, given = givenAuto(argv);
  for (const tile of tilesOf(argv, root)) {
    if (given[tile]) {
      tiles[tile] = given[tile];
      if (existsSync(join(root, 'facts', `${tile}.json.gz`))) {
        const made = auditBuildings(root, tile);
        auditHashes[tile] = await writeAuditTile({ store, city: CITY, tile, buildings: made.buildings, inputs: made.inputs });
      }
      continue;
    }
    const shape = join(root, 'shape', `${tile}.json.gz`);
    if (!existsSync(shape)) throw new Error(`${tile}: 모양 결정 파일이 없습니다`);
    const data = readJson(shape);
    tiles[tile] = await writeAutoTile({ store, city: CITY, tile, buildings: data.buildings, inputs: data.inputs ?? {} });
    const made = auditBuildings(root, tile);
    auditHashes[tile] = await writeAuditTile({ store, city: CITY, tile, buildings: made.buildings, inputs: made.inputs });
  }
  const done = await publishBuildings({ db: pool, store, city: CITY, actor, origin: 'pipeline', tiles, audit: auditHashes });
  return { revision: done.revision, tiles: Object.keys(tiles).length, audit: auditHashes };
}

/** 지도가 `window.__buildings()`로 낸 기록(1.10)을 마지막 발행 번호로 적는다. */
async function use(pool, argv, root) {
  const { rows } = await pool.query('SELECT max(revision) AS revision FROM building_releases WHERE city = $1', [CITY]);
  const revision = rows[0].revision;
  if (!revision) throw new Error('발행본이 없습니다');
  let count = 0;
  for (const tile of tilesOf(argv, root)) {
    const path = join(root, 'run/use', `${tile}.json`);
    if (!existsSync(path)) continue;
    const data = JSON.parse(readFileSync(path, 'utf8'));
    for (const row of Array.isArray(data) ? data : data.buildings ?? [data]) {
      if (!isBuildingKey(row.key)) continue;
      const checks = { triangles: row.triangles ?? null, topM: row.topM ?? null, floorsDrawn: row.floorsDrawn ?? null, parts: row.parts ?? [], civic: row.civic ?? null, settings: row.settings ?? null };
      await pool.query('SELECT record_building_use($1, $2, $3, $4, $5, $6, $7::jsonb)', [CITY, revision, row.key, row.kind, row.model ?? null, row.fallback ?? null, JSON.stringify(checks)]);
      count += 1;
    }
  }
  return { revision, recorded: count };
}

async function main() {
  const [command, ...argv] = process.argv.slice(2);
  if (command === 'put-model') return console.log(JSON.stringify(await putModel(argv)));
  const root = factoryRoot();
  if (command === 'audit') return console.log(JSON.stringify(await audit(argv, root)));
  if (command === 'put-auto') return console.log(JSON.stringify(await putAuto(argv)));
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
  try {
    const run = { landmarks, 'zone-results': zoneResults, save, publish, rollback, use, status }[command];
    if (!run) throw new Error('명령: landmarks · zone-results · audit · put-auto · put-model · save · publish · rollback · use · status');
    console.log(JSON.stringify(await run(pool, argv, root)));
  } finally { await pool.end(); }
}

if (process.argv[1] && resolve(process.argv[1]) === new URL(import.meta.url).pathname) await main().catch((error) => { console.error(error.message); process.exit(1); });
