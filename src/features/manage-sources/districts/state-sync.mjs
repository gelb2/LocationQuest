// 정본: [수집과 적재](../../../../SOURCE-PIPELINE-CANON.md#수집과-적재)
// 비공개 R2 상태 버킷(locationquest-districts-state)과 SQLite·주소록·피드·백업을 잠금·해시·CAS로 동기화한다.
import { createHash, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { gunzipSync, gzipSync } from 'node:zlib';
import { fingerprint, verify } from './backup.mjs';
import { createR2Client, r2ConfigFromEnv } from './r2-s3.mjs';
import { koreanDay } from './rules.mjs';
import { openStore } from './store.mjs';
import { kept, tables } from './store.sql.mjs';

export const DEFAULT_STATE_BUCKET = 'locationquest-districts-state';
export const LOCK_KEY = 'state/lock.json';
export const MANIFEST_KEY = 'state/districts.manifest.json';
export const DB_GZ_KEY = 'state/districts.sqlite.gz';
export const BOOK_MANIFEST_KEY = 'state/address-book.manifest.json';
export const BOOK_GZ_KEY = 'state/address-book.sqlite.gz';
export const SNAPSHOT_PREFIX = 'state/snapshots/districts-';
export const BACKUP_PREFIX = 'backups/districts-';
export const FEED_PREFIX = 'state/feeds/';

export const FEED_FILES = [
  'OA-15486.json',
  'OA-2269.json',
  'OA-21050.json',
  'OA-21051.json',
  'OA-21052.json',
  'std-15017323.json',
  'std-15012894.json',
  'std-15013104.json',
  'std-15013106.json',
  'hangang.json',
  'heritage.json',
  'royal.json',
];

const LOCAL_MANIFEST_FILE = '.state-manifest.json';
const LOCAL_LOCK_FILE = '.lock-owner.json';

const sha256Hex = buf => createHash('sha256').update(buf).digest('hex');

function compactTimestamp(ms) {
  return new Date(ms).toISOString().replace(/[-:]/gu, '').replace(/\.\d+Z$/u, 'Z');
}

function countsFromFingerprint(fp) {
  return Object.fromEntries(Object.entries(fp).map(([table, value]) => [table, Number.parseInt(value, 10)]));
}

function checkIntegrity(sqlitePath) {
  const copy = new DatabaseSync(sqlitePath, { readOnly: true });
  try {
    const [{ integrity_check: sound }] = copy.prepare('PRAGMA integrity_check').all();
    if (sound !== 'ok') throw new Error('SQLite 무결성 검사 실패: ' + sound);
  } finally {
    copy.close();
  }
}

/** 분산 잠금 획득: If-None-Match:* 시도, 만료된 잠금은 If-Match:<oldEtag>로 회수한다. */
export async function acquireLock(
  client,
  bucket = DEFAULT_STATE_BUCKET,
  { owner = `worker-${randomUUID()}`, ttlMs = 50 * 60_000, now = Date.now } = {},
) {
  const at = now();
  const payload = {
    owner,
    acquiredAt: new Date(at).toISOString(),
    expiresAt: new Date(at + ttlMs).toISOString(),
    runId: process.env.GITHUB_RUN_ID || null,
  };
  const body = JSON.stringify(payload);

  const first = await client.putObject(bucket, LOCK_KEY, body, {
    contentType: 'application/json',
    ifNoneMatch: '*',
  });
  if (first.ok) return { acquired: true, stolen: false, etag: first.etag, lock: payload };

  const existing = await client.getObject(bucket, LOCK_KEY);
  if (existing.notFound) {
    const retry = await client.putObject(bucket, LOCK_KEY, body, {
      contentType: 'application/json',
      ifNoneMatch: '*',
    });
    if (retry.ok) return { acquired: true, stolen: false, etag: retry.etag, lock: payload };
    return { acquired: false, contested: true };
  }

  let held;
  try {
    held = JSON.parse(existing.body.toString('utf8'));
  } catch {
    held = { owner: 'corrupt', expiresAt: new Date(0).toISOString() };
  }

  const expiresAt = Date.parse(held.expiresAt);
  if (Number.isFinite(expiresAt) && expiresAt > at) {
    return { acquired: false, heldBy: held };
  }

  const takeover = await client.putObject(bucket, LOCK_KEY, body, {
    contentType: 'application/json',
    ifMatch: existing.etag,
  });
  if (takeover.ok) {
    return { acquired: true, stolen: true, previousOwner: held.owner, etag: takeover.etag, lock: payload };
  }
  return { acquired: false, contested: true, heldBy: held };
}

/** 분산 잠금 해제: 소유자가 일치할 때만 삭제한다. */
export async function releaseLock(client, bucket = DEFAULT_STATE_BUCKET, { owner, force = false } = {}) {
  const existing = await client.getObject(bucket, LOCK_KEY);
  if (existing.notFound) return { released: true, alreadyFree: true };

  if (owner && !force) {
    let held = null;
    try { held = JSON.parse(existing.body.toString('utf8')); } catch {}
    if (held?.owner && held.owner !== owner) {
      return { released: false, reason: 'not_owner', heldBy: held };
    }
  }
  await client.deleteObject(bucket, LOCK_KEY);
  return { released: true, alreadyFree: false };
}

/** 주소록 매니페스트의 원본 SHA-256만 조회한다(actions/cache 키 용도). */
export async function getAddressBookHash(client, bucket = DEFAULT_STATE_BUCKET) {
  const res = await client.getObject(bucket, BOOK_MANIFEST_KEY);
  if (res.notFound) return null;
  const manifest = JSON.parse(res.body.toString('utf8'));
  return manifest.rawSha256 ?? null;
}

/** 주소록 SQLite를 내려받는다. 로컬 파일의 SHA-256이 매니페스트와 같으면 내려받기를 건너뛴다. */
export async function pullAddressBook(client, bucket, dataDir, { tell = () => {} } = {}) {
  const manifestRes = await client.getObject(bucket, BOOK_MANIFEST_KEY);
  if (manifestRes.notFound) {
    tell('원격 주소록 매니페스트가 없어 건너뜁니다');
    return { skipped: true, missing: true };
  }
  const manifest = JSON.parse(manifestRes.body.toString('utf8'));
  const target = join(dataDir, 'address-book.sqlite');

  if (existsSync(target) && manifest.rawSha256) {
    const existingHash = sha256Hex(await readFile(target));
    if (existingHash === manifest.rawSha256) {
      tell(`주소록 캐시 일치(${manifest.rawSha256.slice(0, 12)}), 내려받기 생략`);
      return { skipped: true, sha256: existingHash };
    }
  }

  const gzRes = await client.getObject(bucket, BOOK_GZ_KEY);
  if (gzRes.notFound) throw new Error('원격 주소록 파일(state/address-book.sqlite.gz)이 없습니다');
  const gzHash = sha256Hex(gzRes.body);
  if (manifest.gzipSha256 && gzHash !== manifest.gzipSha256) {
    throw new Error(`주소록 gzip SHA-256 불일치: 기대 ${manifest.gzipSha256}, 실제 ${gzHash}`);
  }
  const raw = gunzipSync(gzRes.body);
  const rawHash = sha256Hex(raw);
  if (manifest.rawSha256 && rawHash !== manifest.rawSha256) {
    throw new Error(`주소록 원본 SHA-256 불일치: 기대 ${manifest.rawSha256}, 실제 ${rawHash}`);
  }
  const part = target + '.part';
  await writeFile(part, raw);
  try {
    checkIntegrity(part);
  } catch (error) {
    await rm(part, { force: true });
    throw error;
  }
  await rename(part, target);
  tell(`주소록 내려받기 완료(${raw.length}B, ${rawHash.slice(0, 12)})`);
  return { skipped: false, sha256: rawHash, bytes: raw.length };
}

/** 원격 상태 SQLite와 매니페스트를 내려받고 무결성을 검증한다. */
export async function pullState(
  client,
  bucket,
  dataDir,
  { includeAddressBook = true, allowEmpty = false, tell = () => {} } = {},
) {
  await mkdir(dataDir, { recursive: true });
  const manifestRes = await client.getObject(bucket, MANIFEST_KEY);
  if (manifestRes.notFound) {
    if (allowEmpty) return { manifest: null, etag: null, empty: true };
    throw new Error(`원격 상태 매니페스트(${MANIFEST_KEY})가 없습니다`);
  }
  const manifest = JSON.parse(manifestRes.body.toString('utf8'));
  const dbKey = manifest.snapshotKey || DB_GZ_KEY;
  let gzRes = await client.getObject(bucket, dbKey);
  if (gzRes.notFound && dbKey !== DB_GZ_KEY) {
    gzRes = await client.getObject(bucket, DB_GZ_KEY);
  }
  if (gzRes.notFound) throw new Error(`원격 상태 DB(${dbKey})가 없습니다`);

  const gzHash = sha256Hex(gzRes.body);
  if (gzHash !== manifest.gzipSha256) {
    throw new Error(`상태 DB gzip SHA-256 불일치: 기대 ${manifest.gzipSha256}, 실제 ${gzHash}`);
  }
  const raw = gunzipSync(gzRes.body);
  const rawHash = sha256Hex(raw);
  if (rawHash !== manifest.rawSha256) {
    throw new Error(`상태 DB 원본 SHA-256 불일치: 기대 ${manifest.rawSha256}, 실제 ${rawHash}`);
  }

  const dbPath = join(dataDir, 'districts.sqlite');
  const part = dbPath + '.part';
  await writeFile(part, raw);
  try {
    checkIntegrity(part);
  } catch (error) {
    await rm(part, { force: true });
    throw error;
  }
  await rm(dbPath + '-wal', { force: true });
  await rm(dbPath + '-shm', { force: true });
  await rename(part, dbPath);
  await writeFile(join(dataDir, LOCAL_MANIFEST_FILE), JSON.stringify({ etag: manifestRes.etag ?? null, manifest }));
  tell(`상태 DB 내려받기 완료(${raw.length}B, ${rawHash.slice(0, 12)})`);

  const addressBook = includeAddressBook ? await pullAddressBook(client, bucket, dataDir, { tell }) : null;
  return { manifest, etag: manifestRes.etag ?? null, rawBytes: raw.length, addressBook };
}

function createVerifiedSnapshot(dbPath, snapshotPath) {
  const store = openStore(dbPath);
  try {
    store.db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    const wanted = fingerprint(store.db);
    store.db.prepare('VACUUM INTO ?').run(snapshotPath);
    verify(snapshotPath, wanted);
    return { wanted, tableCounts: countsFromFingerprint(wanted) };
  } finally {
    store.close();
  }
}

/** 로컬 SQLite를 VACUUM INTO 스냅샷으로 검증·단조 증가 검사·업로드·CAS 커밋한다. */
export async function commitState(
  client,
  bucket,
  dataDir,
  { prevManifest, prevEtag, now = Date.now, keepSnapshots = 3, tell = () => {} } = {},
) {
  const localMetaPath = join(dataDir, LOCAL_MANIFEST_FILE);
  if (prevManifest === undefined && prevEtag === undefined && existsSync(localMetaPath)) {
    const saved = JSON.parse(await readFile(localMetaPath, 'utf8'));
    prevManifest = saved.manifest ?? null;
    prevEtag = saved.etag ?? null;
  }

  const dbPath = join(dataDir, 'districts.sqlite');
  const snapshotPath = join(dataDir, `districts.commit.${randomUUID()}.sqlite.part`);
  await rm(snapshotPath, { force: true });

  let wanted, tableCounts, rawBuf;
  try {
    ({ wanted, tableCounts } = createVerifiedSnapshot(dbPath, snapshotPath));
    // 단조 증가 가드: 덧붙이기 전용 표의 행 수가 직전 매니페스트보다 줄면 커밋을 즉시 중단한다.
    if (prevManifest?.tableCounts) {
      for (const table of kept) {
        const before = Number(prevManifest.tableCounts[table] ?? 0);
        const after = Number(tableCounts[table] ?? 0);
        if (after < before) {
          throw new Error(`단조 증가 가드 위반: ${table} 행 수가 줄었습니다 (${before} → ${after})`);
        }
      }
    }
    rawBuf = await readFile(snapshotPath);
  } finally {
    await rm(snapshotPath, { force: true });
  }

  const rawSha256 = sha256Hex(rawBuf);
  const gzBuf = gzipSync(rawBuf, { level: 9 });
  const gzipSha256 = sha256Hex(gzBuf);
  const at = now();
  const snapshotKey = `${SNAPSHOT_PREFIX}${compactTimestamp(at)}-${rawSha256.slice(0, 8)}.sqlite.gz`;

  await client.putObject(bucket, snapshotKey, gzBuf, { contentType: 'application/gzip' });

  const manifest = {
    version: 1,
    createdAt: new Date(at).toISOString(),
    snapshotKey,
    rawSha256,
    gzipSha256,
    rawBytes: rawBuf.length,
    gzipBytes: gzBuf.length,
    tableCounts,
    fingerprint: wanted,
  };

  const casOptions = prevEtag
    ? { contentType: 'application/json', ifMatch: prevEtag }
    : { contentType: 'application/json', ifNoneMatch: '*' };
  const putManifest = await client.putObject(bucket, MANIFEST_KEY, JSON.stringify(manifest), casOptions);
  if (putManifest.preconditionFailed) {
    const err = new Error('상태 매니페스트 CAS 충돌(412): 다른 실행이 먼저 상태를 갱신했습니다');
    err.status = 412;
    err.preconditionFailed = true;
    throw err;
  }

  await client.putObject(bucket, DB_GZ_KEY, gzBuf, { contentType: 'application/gzip' });
  await writeFile(localMetaPath, JSON.stringify({ etag: putManifest.etag ?? null, manifest }));

  const listed = await client.listObjectsV2(bucket, { prefix: SNAPSHOT_PREFIX });
  const snapKeys = listed.objects.map(obj => obj.key).filter(k => k.endsWith('.sqlite.gz')).sort();
  const toPrune = snapKeys.slice(0, Math.max(0, snapKeys.length - keepSnapshots));
  for (const key of toPrune) await client.deleteObject(bucket, key);

  tell(`상태 커밋 완료(${rawBuf.length}B → ${gzBuf.length}B, 스냅샷 ${snapshotKey}, 정리 ${toPrune.length}개)`);
  return { manifest, etag: putManifest.etag ?? null, snapshotKey, pruned: toPrune };
}

/** 검증된 주간 백업을 R2에 올리고 최근 N벌만 남긴다. */
export async function backupState(
  client,
  bucket,
  dataDir,
  { day, now = Date.now, keepBackups = 4, tell = () => {} } = {},
) {
  const at = now();
  const targetDay = day ?? koreanDay(at);
  const dbPath = join(dataDir, 'districts.sqlite');
  const snapshotPath = join(dataDir, `districts.backup.${randomUUID()}.sqlite.part`);
  await rm(snapshotPath, { force: true });

  let wanted, tableCounts, rawBuf;
  try {
    ({ wanted, tableCounts } = createVerifiedSnapshot(dbPath, snapshotPath));
    rawBuf = await readFile(snapshotPath);
  } finally {
    await rm(snapshotPath, { force: true });
  }

  const rawSha256 = sha256Hex(rawBuf);
  const gzBuf = gzipSync(rawBuf, { level: 9 });
  const gzipSha256 = sha256Hex(gzBuf);
  const gzKey = `${BACKUP_PREFIX}${targetDay}.sqlite.gz`;
  const manifestKey = `${BACKUP_PREFIX}${targetDay}.manifest.json`;
  const manifest = {
    version: 1,
    day: targetDay,
    createdAt: new Date(at).toISOString(),
    rawSha256,
    gzipSha256,
    rawBytes: rawBuf.length,
    gzipBytes: gzBuf.length,
    tableCounts,
    fingerprint: wanted,
  };

  await client.putObject(bucket, gzKey, gzBuf, { contentType: 'application/gzip' });
  await client.putObject(bucket, manifestKey, JSON.stringify(manifest), { contentType: 'application/json' });

  const listed = await client.listObjectsV2(bucket, { prefix: BACKUP_PREFIX });
  const days = [...new Set(
    listed.objects
      .map(obj => /^backups\/districts-(\d{4}-\d{2}-\d{2})\.(?:sqlite\.gz|manifest\.json)$/u.exec(obj.key)?.[1])
      .filter(Boolean),
  )].sort();
  const staleDays = days.slice(0, Math.max(0, days.length - keepBackups));
  const pruned = [];
  for (const oldDay of staleDays) {
    for (const key of [`${BACKUP_PREFIX}${oldDay}.sqlite.gz`, `${BACKUP_PREFIX}${oldDay}.manifest.json`]) {
      await client.deleteObject(bucket, key);
      pruned.push(key);
    }
  }

  tell(`R2 백업 완료(${gzKey}, ${gzBuf.length}B, 정리 ${staleDays.length}일분)`);
  return { day: targetDay, gzKey, manifestKey, manifest, pruned };
}

/** 수집된 피드 JSON 파일들을 압축해 R2에 올린다. */
export async function pushFeeds(client, bucket, dataDir, { names = FEED_FILES, tell = () => {} } = {}) {
  const uploaded = [];
  for (const name of names) {
    const file = join(dataDir, name);
    if (!existsSync(file)) continue;
    const raw = await readFile(file);
    const gz = gzipSync(raw, { level: 9 });
    const key = `${FEED_PREFIX}${name}.gz`;
    await client.putObject(bucket, key, gz, { contentType: 'application/gzip' });
    uploaded.push({ name, key, rawBytes: raw.length, gzipBytes: gz.length });
  }
  tell(`피드 업로드 완료(${uploaded.length}개)`);
  return { uploaded };
}

/** R2에서 피드 파일들을 내려받아 복원한다. */
export async function pullFeeds(client, bucket, dataDir, { tell = () => {} } = {}) {
  await mkdir(dataDir, { recursive: true });
  const listed = await client.listObjectsV2(bucket, { prefix: FEED_PREFIX });
  const downloaded = [];
  for (const obj of listed.objects) {
    const match = /^state\/feeds\/([A-Za-z0-9_.-]+\.json)\.gz$/u.exec(obj.key);
    if (!match) continue;
    const name = match[1];
    const res = await client.getObject(bucket, obj.key);
    if (res.notFound) continue;
    const raw = gunzipSync(res.body);
    JSON.parse(raw.toString('utf8'));
    const target = join(dataDir, name);
    const part = target + '.part';
    await writeFile(part, raw);
    await rename(part, target);
    downloaded.push({ name, key: obj.key, bytes: raw.length });
  }
  tell(`피드 내려받기 완료(${downloaded.length}개)`);
  return { downloaded };
}

/** 로컬 보관 폴더의 districts.sqlite·address-book.sqlite·피드를 비공개 R2로 최초 이관한다. */
export async function bootstrapState(
  client,
  bucket,
  localDataDir,
  { force = false, now = Date.now, tell = () => {} } = {},
) {
  if (!force) {
    const head = await client.headObject(bucket, MANIFEST_KEY);
    if (head.exists) {
      throw new Error(`원격 상태(${MANIFEST_KEY})가 이미 존재합니다. 덮어쓰려면 --force를 지정하세요`);
    }
  }

  let prevEtag = null;
  if (force) {
    const existing = await client.headObject(bucket, MANIFEST_KEY);
    if (existing.exists) prevEtag = existing.etag ?? null;
  }

  const districts = await commitState(client, bucket, localDataDir, {
    prevManifest: null,
    prevEtag,
    now,
    tell,
  });

  let addressBook = null;
  const bookPath = join(localDataDir, 'address-book.sqlite');
  if (existsSync(bookPath)) {
    checkIntegrity(bookPath);
    const rawBook = await readFile(bookPath);
    const gzBook = gzipSync(rawBook, { level: 9 });
    const bookManifest = {
      version: 1,
      createdAt: new Date(now()).toISOString(),
      rawSha256: sha256Hex(rawBook),
      gzipSha256: sha256Hex(gzBook),
      rawBytes: rawBook.length,
      gzipBytes: gzBook.length,
    };
    await client.putObject(bucket, BOOK_GZ_KEY, gzBook, { contentType: 'application/gzip' });
    await client.putObject(bucket, BOOK_MANIFEST_KEY, JSON.stringify(bookManifest), { contentType: 'application/json' });
    addressBook = bookManifest;
    tell(`주소록 이관 완료(${rawBook.length}B → ${gzBook.length}B)`);
  }

  const feeds = await pushFeeds(client, bucket, localDataDir, { tell });
  return { districts, addressBook, feeds, tables: tables.length };
}

async function runCli(argv) {
  const [cmd, ...rest] = argv;
  const after = flag => (rest.includes(flag) ? rest[rest.indexOf(flag) + 1] : undefined);
  const bucket = after('--bucket') ?? (process.env.LQ_R2_STATE_BUCKET?.trim() || DEFAULT_STATE_BUCKET);
  const cfg = r2ConfigFromEnv(process.env);
  if (!cfg) throw new Error('LQ_R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY 환경 변수가 필요합니다');
  const client = createR2Client(cfg);
  const tell = line => console.log(line);

  if (cmd === 'address-book-hash') {
    const hash = await getAddressBookHash(client, bucket);
    console.log(hash ?? 'none');
    return;
  }

  const dataDir = rest[0] && !rest[0].startsWith('--') ? rest[0] : undefined;
  if (!dataDir) throw new Error(`사용법: state-sync.mjs <lock|unlock|pull|commit|backup|bootstrap|pull-feeds|push-feeds|address-book-hash> <dataDir>`);

  if (cmd === 'lock') {
    await mkdir(dataDir, { recursive: true });
    const owner = after('--owner') ?? `cli-${randomUUID()}`;
    const ttlMs = after('--ttl') ? Number(after('--ttl')) : 50 * 60_000;
    const result = await acquireLock(client, bucket, { owner, ttlMs });
    if (!result.acquired) {
      console.error(`잠금 획득 실패: ${JSON.stringify(result)}`);
      process.exitCode = 1;
      return;
    }
    await writeFile(join(dataDir, LOCAL_LOCK_FILE), JSON.stringify({ owner, acquiredAt: result.lock.acquiredAt }));
    console.log(`잠금 획득 완료(${owner}${result.stolen ? `, 만료 잠금 회수: ${result.previousOwner}` : ''})`);
    return;
  }
  if (cmd === 'unlock') {
    let owner = after('--owner');
    const lockFile = join(dataDir, LOCAL_LOCK_FILE);
    if (!owner && existsSync(lockFile)) {
      owner = JSON.parse(await readFile(lockFile, 'utf8')).owner;
    }
    const result = await releaseLock(client, bucket, { owner, force: rest.includes('--force') });
    await rm(lockFile, { force: true });
    console.log(`잠금 해제 결과: ${JSON.stringify(result)}`);
    if (!result.released) process.exitCode = 1;
    return;
  }
  if (cmd === 'pull') {
    await pullState(client, bucket, dataDir, {
      includeAddressBook: !rest.includes('--no-address-book'),
      allowEmpty: rest.includes('--allow-empty'),
      tell,
    });
    return;
  }
  if (cmd === 'commit') {
    await commitState(client, bucket, dataDir, { tell });
    return;
  }
  if (cmd === 'backup') {
    await backupState(client, bucket, dataDir, { day: after('--day'), tell });
    return;
  }
  if (cmd === 'push-feeds') {
    await pushFeeds(client, bucket, dataDir, { tell });
    return;
  }
  if (cmd === 'pull-feeds') {
    await pullFeeds(client, bucket, dataDir, { tell });
    return;
  }
  if (cmd === 'bootstrap') {
    await bootstrapState(client, bucket, dataDir, { force: rest.includes('--force'), tell });
    return;
  }
  throw new Error(`알 수 없는 명령: ${cmd}`);
}

if (import.meta.main ?? process.argv[1] === new URL(import.meta.url).pathname) {
  await runCli(process.argv.slice(2));
}
