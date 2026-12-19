// 발행 전 설정을 캡처 서버가 /api/map/buildings/<도시>/…로 내주는 폴더 모양으로 쓴다(설계 10.6의 4, 1.15).
//   current(와 current.json)  {"v":1,"city","revision","tiles":{조각:해시12}}
//   tiles/<조각>-<해시12>     {"v":1,"tile","inputs","buildings":{건물키:설정}} (gzip)
//   models/<해시12>           부품 모형(1.7) (gzip)
import { copyFileSync, existsSync, mkdirSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { OUT, locate } from './paths.mjs';
import { F } from './paths.mjs';
import { readGz } from './subject.mjs';

let contract;
/** 공통 약속(store의 contract.mjs). 저장소에 있으면 그것을, 아직 병합 전이면 옆 작업 폴더의 것을 쓴다. */
export async function loadContract() {
  if (!contract) contract = await import(pathToFileURL(locate('src/shared/buildings/contract.mjs').path));
  return contract;
}

export const hash12 = bytes => createHash('sha256').update(bytes).digest('hex').slice(0, 12);

/** 구역 조각의 자동 설정(shape) 파일을 발행 모양으로 한 번만 써 둔다. 조각 이름 → 해시. */
export async function writeAutoPub(zone, tiles) {
  const { canonicalJson } = await loadContract();
  const dir = join(OUT, 'auto-pub', zone, 'tiles');
  mkdirSync(dir, { recursive: true });
  const hashes = {};
  for (const tile of tiles) {
    const file = join(F, 'shape', `${tile}.json.gz`);
    if (!existsSync(file)) continue;
    const body = readGz(file);
    const raw = Buffer.from(canonicalJson({ v: 1, tile, inputs: body.inputs ?? {}, buildings: body.buildings }), 'utf8');
    const hash = hash12(raw);
    const path = join(dir, `${tile}-${hash}`);
    if (!existsSync(path)) writeFileSync(path, gzipSync(raw, { level: 9 }));
    hashes[tile] = hash;
  }
  return { dir, hashes };
}

/**
 * 한 회차의 발행 폴더. 자동 조각은 모두 한 번 쓴 파일을 가리키고, 그 명소가 든 조각만 설정을 덮어쓴 새 파일이다(덮어쓴 건물에 `o:1`).
 * `override`는 {건물키: 설정}, `models`는 {해시: 모형 객체}.
 */
export async function writeRoundPub({ zone, dir, tile, override, models = {}, autoPub }) {
  const { canonicalJson, mergeSettings, checkSettings } = await loadContract();
  mkdirSync(join(dir, 'tiles'), { recursive: true });
  const tiles = { ...autoPub.hashes };
  const body = readGz(join(F, 'shape', `${tile}.json.gz`));
  const buildings = { ...body.buildings };
  for (const [key, settings] of Object.entries(override)) {
    const merged = mergeSettings(buildings[key] ?? {}, settings);
    const verdict = checkSettings(merged);
    if (!verdict.ok) throw new Error(`합친 설정이 올바르지 않다 ${key}: ${verdict.errors.slice(0, 3).map(e => `${e.path} ${e.code}`).join(', ')}`);
    buildings[key] = { ...merged, o: 1 };
  }
  const raw = Buffer.from(canonicalJson({ v: 1, tile, inputs: { agents: true }, buildings }), 'utf8');
  const hash = hash12(raw);
  writeFileSync(join(dir, 'tiles', `${tile}-${hash}`), gzipSync(raw, { level: 9 }));
  tiles[tile] = hash;
  for (const other of readdirSync(autoPub.dir)) {
    const name = other.replace(/-[0-9a-f]{12}$/, '');
    if (name === tile || existsSync(join(dir, 'tiles', other))) continue;
    symlinkSync(join(autoPub.dir, other), join(dir, 'tiles', other));
  }
  mkdirSync(join(dir, 'models'), { recursive: true });
  for (const [id, model] of Object.entries(models)) writeFileSync(join(dir, 'models', id), gzipSync(Buffer.from(canonicalJson(model), 'utf8'), { level: 9 }));
  const current = Buffer.from(canonicalJson({ v: 1, city: 'seoul', revision: 0, tiles }), 'utf8');
  writeFileSync(join(dir, 'current'), current);
  writeFileSync(join(dir, 'current.json'), current);
  return { tiles, tileHash: hash, settingsHash: Object.keys(override).length ? hash12(Buffer.from(canonicalJson(buildings[Object.keys(override)[0]]), 'utf8')) : null };
}
