// 안내: [서울 건물 자동 제작기](../README.md)
// 한 구역을 일부만 다시 만들어도 이전에 발행한 다른 조각의 판정과 모형은 남긴다.
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, linkSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { restoreCoordinates } from '../../../src/mapped/coordinate-stream.js';

export const digest = body => createHash('sha256').update(body).digest('hex');
const load = path => existsSync(path) ? readFileSync(path) : null;
const same = (a, b) => a === b || Boolean(a && b && a.equals(b));

export function selectedTiles(request, allowed, staged) {
  const ids = request == null ? [...allowed] : request.split(',');
  if (!ids.length || new Set(ids).size !== ids.length) throw Error('조각 누락 또는 중복');
  for (const id of ids) {
    if (!/^-?\d+_-?\d+$/u.test(id) || !allowed.includes(id)) throw Error('구역 밖 조각 ' + id);
    if (!Object.hasOwn(staged, id)) throw Error('이번 작업에 없는 조각 ' + id);
  }
  return ids;
}

export function mergePublication(previous, update, publicTiles, standingKeys) {
  if (previous && previous.zone !== update.zone) throw Error('공개 기록의 구역 불일치');
  const changed = new Set(Object.keys(update.tiles));
  if (!changed.size) throw Error('빈 공개 기록');
  const kept = Object.keys(previous?.tiles ?? {}).filter(id => !changed.has(id));
  const ledger = {}, tiles = {}, settings = new Map(Object.entries(update.settings));
  for (const id of kept) {
    const hash = previous.tiles[id], item = previous.ledger[id];
    if (!/^-?\d+_-?\d+$/u.test(id) || hash !== publicTiles[id] || !item) throw Error('보존할 조각과 공개 기록 불일치 ' + id);
    const own = standingKeys(id, hash);
    if (own.size !== item.설정) throw Error('보존할 건물 설정 누락 ' + id);
    for (const [key, stamp] of own) {
      if (settings.has(key)) throw Error('같은 건물이 다른 조각에 있음 ' + key);
      settings.set(key, stamp);
    }
    ledger[id] = item;
    tiles[id] = hash;
  }
  for (const id of changed) {
    const item = update.ledger[id];
    if (publicTiles[id] !== update.tiles[id] || !item || item.설정없음.length || item.설정 !== item.건물)
      throw Error('미완성 조각 ' + id);
    ledger[id] = item;
    tiles[id] = update.tiles[id];
  }
  const models = [...(previous?.models ?? []).filter(row => kept.includes(row.tile)), ...update.models];
  const inherited = kept.length ? (previous?.modelsWithoutBuilding ?? []).filter(row => !models.some(m => m.building === row.building)) : [];
  return { ...update, v: 2, ledger, tiles, settings: Object.fromEntries([...settings].sort()), models,
    modelsWithoutBuilding: [...inherited, ...update.modelsWithoutBuilding], updatedTiles: [...changed] };
}

export function checkedLayer(root, id, layer, [hash, size, binary]) {
  if (!/^[a-z][a-z0-9-]*$/iu.test(layer) || !/^[a-f0-9]{64}$/u.test(hash)) throw Error('잘못된 층 ' + id);
  const name = layer + '-' + hash.slice(0, 12) + '.json', prefix = join(root, id, name);
  if (existsSync(prefix) && existsSync(prefix + '.gz')) throw Error('중복된 층 ' + prefix);
  const packed = existsSync(prefix + '.gz'), path = packed ? prefix + '.gz' : prefix;
  const bytes = readFileSync(path), raw = packed ? gunzipSync(bytes) : bytes;
  if (digest(raw) !== hash || raw.length !== size) throw Error('층 원본 해시 또는 크기 불일치 ' + path);
  const value = JSON.parse(raw);
  if (value.schemaVersion !== 1 || value.layer !== layer || value.tile !== id) throw Error('층 주소 불일치 ' + path);
  const files = new Map([[basename(path), bytes]]);
  if (binary !== undefined) {
    if (!/^[a-f0-9]{12}$/u.test(binary)) throw Error('좌표 파일 이름 불일치 ' + id);
    const key = layer + '-' + binary + '.bin.gz', body = readFileSync(join(root, id, key));
    const bin = gunzipSync(body);
    if (!digest(bin).startsWith(binary) || !raw.equals(restoreCoordinates(bin, size)))
      throw Error('게임 좌표와 원본 불일치 ' + id + '/' + layer);
    files.set(key, body);
  }
  return { value, files };
}

// 새 파일을 모두 검사한 다음 목록만 교체한다. 같은 파일을 쓰는 다른 실행과 충돌하면 중단한다.
// 이전 목록은 실행 기록 옆에 내용 해시별로 보존한다. 이 목록으로 되돌릴 수 있게 기존 원본은 지우지 않는다.
export function transaction(folder, pointers) {
  const before = new Map(pointers.map(path => [path, load(path)]));
  const assets = new Map(), updates = new Map(), retired = new Set();
  const prefix = '.' + process.pid + '-' + randomUUID() + '.part';
  function put(path, bytes, replace) {
    const part = path + prefix;
    mkdirSync(dirname(path), { recursive: true });
    try {
      writeFileSync(part, bytes, { flag: 'wx' });
      if (replace) renameSync(part, path);
      else linkSync(part, path);
    } finally { rmSync(part, { force: true }); }
  }
  function stage(path, bytes) {
    if (retired.has(path)) throw Error('이미 옮기기로 한 공개 파일 ' + path);
    const body = Buffer.from(bytes);
    if (before.has(path)) updates.set(path, body);
    else {
      const held = assets.get(path);
      if (held && !same(held, body)) throw Error('같은 경로에 두 원본 ' + path);
      assets.set(path, body);
    }
  }
  /** 목록을 바꾼 뒤에만 이전 생성 파일을 옮긴다. 복구에 쓸 내용은 보존한다. */
  function retire(path, bytes) {
    if (before.has(path) || assets.has(path)) throw Error('이미 준비한 공개 파일 ' + path);
    before.set(path, Buffer.from(bytes));
    retired.add(path);
  }
  function commit() {
    const lock = join(folder, 'publish.lock');
    mkdirSync(folder, { recursive: true });
    mkdirSync(lock);
    const created = [], replaced = [];
    try {
      writeFileSync(join(lock, 'pid'), String(process.pid));
      for (const [path, bytes] of before) {
        if (!same(load(path), bytes)) throw Error('검사 도중 공개 목록이 바뀜 ' + path);
        if (bytes && (retired.has(path) || updates.has(path) && !same(bytes, updates.get(path)))) {
          const backup = join(folder, 'published-history', digest(bytes) + '-' + basename(path));
          if (!existsSync(backup)) put(backup, bytes, false);
          if (!same(load(backup), bytes)) throw Error('이전 공개 목록 보존 실패 ' + path);
        }
      }
      for (const [path, bytes] of assets) {
        const prior = load(path);
        if (prior) {
          if (!same(prior, bytes) && !(path.endsWith('.gz') && same(gunzipSync(prior), gunzipSync(bytes))))
            throw Error('파일 이름과 다른 기존 원본 ' + path);
          continue;
        }
        put(path, bytes, false);
        created.push(path);
      }
      for (const [path, bytes] of updates) {
        if (same(bytes, before.get(path))) continue;
        if (!same(load(path), before.get(path))) throw Error('반영 도중 공개 목록이 바뀜 ' + path);
        put(path, bytes, true);
        replaced.push(path);
      }
      for (const path of retired) {
        if (!same(load(path), before.get(path))) throw Error('반영 도중 이전 파일이 바뀜 ' + path);
        rmSync(path);
        replaced.push(path);
      }
    } catch (error) {
      for (const path of replaced.reverse()) {
        if (!same(load(path), retired.has(path) ? null : updates.get(path))) throw Error('복구 도중 공개 목록이 바뀜 ' + path, { cause: error });
        if (before.get(path)) put(path, before.get(path), true);
        else rmSync(path);
      }
      for (const path of created) if (same(load(path), assets.get(path))) rmSync(path);
      throw error;
    } finally { rmSync(lock, { recursive: true, force: true }); }
  }
  return { stage, retire, commit, original: path => before.get(path) };
}
