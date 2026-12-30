import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import {
  acquireLock,
  backupState,
  bootstrapState,
  commitState,
  DB_GZ_KEY,
  MANIFEST_KEY,
  pullFeeds,
  pullState,
  pushFeeds,
  releaseLock,
} from './state-sync.mjs';
import { openStore } from './store.mjs';

/** 조건부 If-None-Match / If-Match를 지원하는 메모리 R2 목업. */
export function createMemoryR2() {
  const store = new Map();
  let seq = 0;
  const fullKey = (bucket, key) => `${bucket}/${key}`;
  const gets = [];
  return {
    store,
    gets,
    async getObject(bucket, key) {
      gets.push(key);
      const item = store.get(fullKey(bucket, key));
      if (!item) return { ok: false, status: 404, notFound: true };
      return { ok: true, status: 200, body: Buffer.from(item.body), etag: item.etag, contentType: item.contentType, contentLength: item.body.length };
    },
    async headObject(bucket, key) {
      const item = store.get(fullKey(bucket, key));
      if (!item) return { ok: false, status: 404, exists: false, notFound: true };
      return { ok: true, status: 200, exists: true, etag: item.etag, contentType: item.contentType, contentLength: item.body.length };
    },
    async putObject(bucket, key, body, { contentType, ifNoneMatch, ifMatch } = {}) {
      const k = fullKey(bucket, key);
      const existing = store.get(k);
      if (ifNoneMatch === '*' && existing) return { ok: false, status: 412, preconditionFailed: true };
      if (ifMatch && (!existing || existing.etag !== ifMatch)) return { ok: false, status: 412, preconditionFailed: true };
      const buf = Buffer.isBuffer(body) ? Buffer.from(body) : Buffer.from(body);
      const etag = `"etag-${++seq}-${createHash('sha256').update(buf).digest('hex').slice(0, 8)}"`;
      store.set(k, { body: buf, etag, contentType });
      return { ok: true, status: 200, etag };
    },
    async deleteObject(bucket, key) {
      const k = fullKey(bucket, key);
      const existed = store.delete(k);
      return { ok: true, status: existed ? 204 : 404, notFound: !existed };
    },
    async listObjectsV2(bucket, { prefix = '' } = {}) {
      const head = `${bucket}/${prefix}`;
      const objects = [];
      for (const [k, v] of store.entries()) {
        if (!k.startsWith(head)) continue;
        objects.push({ key: k.slice(bucket.length + 1), size: v.body.length, etag: v.etag.replace(/^"|"$/gu, '') });
      }
      objects.sort((a, b) => a.key.localeCompare(b.key));
      return { ok: true, objects };
    },
  };
}

function seedSqlite(dbPath, rows = 1) {
  const store = openStore(dbPath);
  try {
    for (let i = 0; i < rows; i++) {
      store.aiCalls.record({
        day: '2026-12-30',
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        edition: 1,
        inputHash: 'h' + i,
        batchSize: 10,
        status: 'ok',
        httpStatus: 200,
        finishReason: 'STOP',
        inputTokens: 100,
        outputTokens: 50,
        estimatedCostUsd: 0.0001,
        latencyMs: 250,
      });
    }
    store.note('born', 1767052800000);
  } finally {
    store.close();
  }
}

function createFakeAddressBook(filePath) {
  const db = new DatabaseSync(filePath);
  db.exec('CREATE TABLE places (name TEXT, lat REAL, lon REAL); INSERT INTO places VALUES (\'종로\', 37.57, 126.98);');
  db.close();
}

test('분산 잠금 획득·경합 거절·만료 잠금 회수·소유자 일치 해제를 검증한다', async () => {
  const r2 = createMemoryR2();
  const bucket = 'state-bucket';
  let clock = Date.parse('2026-12-30T03:00:00Z');

  const first = await acquireLock(r2, bucket, { owner: 'runner-1', ttlMs: 60_000, now: () => clock });
  assert.equal(first.acquired, true);
  assert.equal(first.stolen, false);

  // 활성 잠금은 거절된다.
  clock += 30_000;
  const blocked = await acquireLock(r2, bucket, { owner: 'runner-2', ttlMs: 60_000, now: () => clock });
  assert.equal(blocked.acquired, false);
  assert.equal(blocked.heldBy.owner, 'runner-1');

  // 다른 소유자는 잠금을 해제할 수 없다.
  const deniedUnlock = await releaseLock(r2, bucket, { owner: 'runner-2' });
  assert.equal(deniedUnlock.released, false);
  assert.equal(deniedUnlock.reason, 'not_owner');

  // 만료된 잠금은 If-Match로 회수한다.
  clock += 31_000;
  const stolen = await acquireLock(r2, bucket, { owner: 'runner-2', ttlMs: 60_000, now: () => clock });
  assert.equal(stolen.acquired, true);
  assert.equal(stolen.stolen, true);
  assert.equal(stolen.previousOwner, 'runner-1');

  const released = await releaseLock(r2, bucket, { owner: 'runner-2' });
  assert.equal(released.released, true);
});

test('bootstrap → pull 체크섬 검증·주소록 캐시 생략 → commit CAS·스냅샷 3벌 정리를 검증한다', async () => {
  const r2 = createMemoryR2();
  const bucket = 'locationquest-districts-state';
  const srcDir = await mkdtemp(join(tmpdir(), 'lq-src-'));
  const runDir = await mkdtemp(join(tmpdir(), 'lq-run-'));
  try {
    seedSqlite(join(srcDir, 'districts.sqlite'), 2);
    createFakeAddressBook(join(srcDir, 'address-book.sqlite'));
    await writeFile(join(srcDir, 'OA-15486.json'), JSON.stringify([{ TITLE: '전시' }]));

    let clock = Date.parse('2026-12-30T03:00:00Z');
    const boot = await bootstrapState(r2, bucket, srcDir, { now: () => clock });
    assert.ok(boot.districts.manifest.rawSha256);
    assert.ok(boot.addressBook.rawSha256);
    assert.equal(boot.feeds.uploaded.length, 1);

    // 기존 상태가 있으면 --force 없이 bootstrap 거절
    await assert.rejects(bootstrapState(r2, bucket, srcDir), /이미 존재/u);

    // pull 1회차: 주소록 다운로드
    const p1 = await pullState(r2, bucket, runDir);
    assert.equal(p1.addressBook.skipped, false);
    const pulledStore = openStore(join(runDir, 'districts.sqlite'));
    assert.equal(pulledStore.aiCalls.dailyUsage('2026-12-30').calls, 2);
    pulledStore.close();

    // pull 2회차: 주소록 SHA-256 일치 → 내려받기 생략
    r2.gets.length = 0;
    const p2 = await pullState(r2, bucket, runDir);
    assert.equal(p2.addressBook.skipped, true);
    assert.equal(r2.gets.includes('state/address-book.sqlite.gz'), false);

    // 4번 연속 commit → 스냅샷 최근 3벌만 유지
    for (let i = 1; i <= 4; i++) {
      clock += 60_000;
      seedSqlite(join(runDir, 'districts.sqlite'), 1);
      await commitState(r2, bucket, runDir, { now: () => clock });
    }
    const snaps = await r2.listObjectsV2(bucket, { prefix: 'state/snapshots/districts-' });
    assert.equal(snaps.objects.length, 3);

    // CAS 충돌이 나면 앞선 실행이 올린 호환용 DB를 보존한다.
    const publishedDb = await r2.getObject(bucket, DB_GZ_KEY);
    seedSqlite(join(runDir, 'districts.sqlite'), 1);
    await assert.rejects(
      commitState(r2, bucket, runDir, { prevManifest: p2.manifest, prevEtag: p2.etag, now: () => clock + 60_000 }),
      err => err.preconditionFailed === true && err.status === 412,
    );
    assert.deepEqual(await r2.getObject(bucket, DB_GZ_KEY), publishedDb);
  } finally {
    await rm(srcDir, { recursive: true, force: true });
    await rm(runDir, { recursive: true, force: true });
  }
});

test('pullState는 매니페스트의 스냅샷을 우선하고 키가 없거나 404일 때만 호환용 DB를 읽는다', async t => {
  const bucket = 'locationquest-districts-state';
  const dir = await mkdtemp(join(tmpdir(), 'lq-pull-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const db = join(dir, 'districts.sqlite');
  seedSqlite(db, 1);
  const staleGzip = gzipSync(await readFile(db));
  seedSqlite(db, 1);
  const raw = await readFile(db);
  const gzip = gzipSync(raw);
  const snapshotKey = 'state/snapshots/districts-current.sqlite.gz';
  const manifest = {
    version: 1,
    rawSha256: createHash('sha256').update(raw).digest('hex'),
    gzipSha256: createHash('sha256').update(gzip).digest('hex'),
  };

  for (const { name, key, snapshot, legacy, reads } of [
    { name: '호환용 DB가 이전 판본이면 스냅샷만 읽는다', key: snapshotKey, snapshot: gzip, legacy: staleGzip, reads: [snapshotKey] },
    { name: 'snapshotKey가 없으면 호환용 DB를 읽는다', legacy: gzip, reads: [DB_GZ_KEY] },
    { name: '스냅샷이 404이면 호환용 DB를 읽는다', key: snapshotKey, legacy: gzip, reads: [snapshotKey, DB_GZ_KEY] },
  ]) {
    await t.test(name, async () => {
      const r2 = createMemoryR2();
      if (snapshot) await r2.putObject(bucket, key, snapshot);
      await r2.putObject(bucket, MANIFEST_KEY, JSON.stringify({ ...manifest, snapshotKey: key }));
      await r2.putObject(bucket, DB_GZ_KEY, legacy);
      const dest = await mkdtemp(join(dir, 'pulled-'));

      await pullState(r2, bucket, dest, { includeAddressBook: false });

      assert.deepEqual(r2.gets, [MANIFEST_KEY, ...reads]);
      assert.deepEqual(await readFile(join(dest, 'districts.sqlite')), raw);
    });
  }
});

test('손상된 gzip·원본 해시·깨진 SQLite를 pull 단계에서 즉시 거절한다', async () => {
  const r2 = createMemoryR2();
  const bucket = 'locationquest-districts-state';
  const dir = await mkdtemp(join(tmpdir(), 'lq-corrupt-'));
  try {
    seedSqlite(join(dir, 'districts.sqlite'), 1);
    const boot = await bootstrapState(r2, bucket, dir);

    // 1) gzip 변조 (불변 snapshotKey 변조 시 즉시 거절)
    const badGz = gzipSync(Buffer.from('corrupt payload'));
    await r2.putObject(bucket, boot.districts.snapshotKey, badGz, { contentType: 'application/gzip' });
    await assert.rejects(pullState(r2, bucket, join(dir, 'p1'), { includeAddressBook: false }), /gzip SHA-256 불일치/u);

    // 2) manifest의 gzipSha256은 맞지만 깨진 SQLite 바이트
    const fakeRaw = Buffer.from('not a sqlite file at all');
    const fakeGz = gzipSync(fakeRaw);
    await r2.putObject(bucket, DB_GZ_KEY, fakeGz, { contentType: 'application/gzip' });
    await r2.putObject(bucket, MANIFEST_KEY, JSON.stringify({
      version: 1,
      rawSha256: createHash('sha256').update(fakeRaw).digest('hex'),
      gzipSha256: createHash('sha256').update(fakeGz).digest('hex'),
    }), { contentType: 'application/json' });
    await assert.rejects(pullState(r2, bucket, join(dir, 'p2'), { includeAddressBook: false }));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('단조 증가 가드: 덧붙이기 전용 표(ai_calls 등) 행 수가 줄면 commit을 즉시 중단하고 R2를 바꾸지 않는다', async () => {
  const r2 = createMemoryR2();
  const bucket = 'locationquest-districts-state';
  const dir = await mkdtemp(join(tmpdir(), 'lq-mono-'));
  const smallerDir = await mkdtemp(join(tmpdir(), 'lq-small-'));
  try {
    seedSqlite(join(dir, 'districts.sqlite'), 5);
    const boot = await bootstrapState(r2, bucket, dir);
    const beforeManifest = (await r2.getObject(bucket, MANIFEST_KEY)).body.toString('utf8');

    // 더 적은 행(2행)을 가진 DB로 commit 시도 → 단조 증가 가드 발동
    seedSqlite(join(smallerDir, 'districts.sqlite'), 2);
    await assert.rejects(
      commitState(r2, bucket, smallerDir, {
        prevManifest: boot.districts.manifest,
        prevEtag: boot.districts.etag,
      }),
      /단조 증가 가드 위반: ai_calls/u,
    );
    // R2 매니페스트는 전혀 바뀌지 않았다.
    assert.equal((await r2.getObject(bucket, MANIFEST_KEY)).body.toString('utf8'), beforeManifest);
  } finally {
    await rm(dir, { recursive: true, force: true });
    await rm(smallerDir, { recursive: true, force: true });
  }
});

test('주간 R2 백업은 최근 4벌만 남기고 피드 push/pull이 왕복 일치한다', async () => {
  const r2 = createMemoryR2();
  const bucket = 'locationquest-districts-state';
  const dir = await mkdtemp(join(tmpdir(), 'lq-bk-'));
  const dest = await mkdtemp(join(tmpdir(), 'lq-feeds-'));
  try {
    seedSqlite(join(dir, 'districts.sqlite'), 1);
    for (const day of ['2026-11-29', '2026-12-06', '2026-12-13', '2026-12-20', '2026-12-27']) {
      await backupState(r2, bucket, dir, { day });
    }
    const backups = await r2.listObjectsV2(bucket, { prefix: 'backups/districts-' });
    const gzKeys = backups.objects.map(o => o.key).filter(k => k.endsWith('.sqlite.gz'));
    assert.deepEqual(gzKeys, [
      'backups/districts-2026-12-06.sqlite.gz',
      'backups/districts-2026-12-13.sqlite.gz',
      'backups/districts-2026-12-20.sqlite.gz',
      'backups/districts-2026-12-27.sqlite.gz',
    ]);

    await writeFile(join(dir, 'OA-15486.json'), JSON.stringify([{ TITLE: '서울 축제' }]));
    await writeFile(join(dir, 'hangang.json'), JSON.stringify({ events: [{ title: '한강' }] }));
    const pushed = await pushFeeds(r2, bucket, dir);
    assert.equal(pushed.uploaded.length, 2);

    const pulled = await pullFeeds(r2, bucket, dest);
    assert.equal(pulled.downloaded.length, 2);
    assert.deepEqual(JSON.parse(await readFile(join(dest, 'OA-15486.json'), 'utf8')), [{ TITLE: '서울 축제' }]);
    assert.deepEqual(JSON.parse(await readFile(join(dest, 'hangang.json'), 'utf8')), { events: [{ title: '한강' }] });
  } finally {
    await rm(dir, { recursive: true, force: true });
    await rm(dest, { recursive: true, force: true });
  }
});
