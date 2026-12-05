import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import pg from 'pg';

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iu;
const digest = /^[0-9a-f]{64}$/u;
const maxBytes = 5 * 1024 * 1024;
const batchLimit = 200;

async function checkFile(path, expectedHash, expectedBytes) {
  let file;
  try {
    file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const info = await file.stat();
    if (!info.isFile() || info.size < 1 || info.size > maxBytes ||
      (expectedBytes !== undefined && info.size !== expectedBytes)) return 'mismatch';

    const hash = createHash('sha256');
    let bytes = 0;
    for await (const chunk of file.createReadStream({ autoClose: false })) {
      bytes += chunk.length;
      if (bytes > maxBytes) return 'mismatch';
      hash.update(chunk);
    }
    return bytes === info.size && hash.digest('hex') === expectedHash ? 'matched' : 'mismatch';
  } catch (error) {
    if (error.code === 'ENOENT') return 'missing';
    if (error.code === 'ELOOP') return 'mismatch';
    throw error;
  } finally {
    await file?.close();
  }
}

async function verifySnapshot(connectionString, storage, after) {
  const client = new pg.Client({ connectionString, statement_timeout: 4000, connectionTimeoutMillis: 2000 });
  await client.connect();
  try {
    await client.query('BEGIN READ ONLY');
    // Participant photos and the field check photos of place administrators (052), in one order of their IDs for the cursor.
    const { rows } = await client.query(`
      SELECT id, check_photo, object_key, object_version, original_hash, byte_count, preview_version, inspection_state FROM (
        SELECT file_id AS id, false AS check_photo, object_key, object_version, encode(sha256, 'hex') AS original_hash,
               byte_count, preview_version, inspection_state
        FROM evidence_files WHERE object_version ~ '^[a-f0-9]{64}$' AND inspection_state <> 'removed'
        UNION ALL
        SELECT check_id, true, photo_key, encode(photo_sha256, 'hex'), encode(photo_sha256, 'hex'), photo_bytes, preview_version, 'ready'
        FROM place_feature_checks) listed
      WHERE $1::uuid IS NULL OR id > $1 ORDER BY id LIMIT $2`, [after, batchLimit + 1]);
    await client.query('COMMIT');

    const page = rows.slice(0, batchLimit);
    const results = { originals: { matched: 0, missing: 0, mismatch: 0 }, previews: { matched: 0, missing: 0, mismatch: 0 } };
    const issues = [];
    for (const file of page) {
      const original = file.object_version === file.original_hash
        ? await checkFile(join(storage, file.object_key), file.original_hash, file.byte_count) : 'mismatch';
      results.originals[original] += 1;
      let preview = 'not_requested';
      if (file.inspection_state === 'ready') {
        preview = digest.test(file.preview_version ?? '')
          ? await checkFile(join(storage, 'previews', file.object_key + '.' + file.preview_version), file.preview_version)
          : 'mismatch';
        results.previews[preview] += 1;
      }
      if (original !== 'matched' || !['not_requested', 'matched'].includes(preview)) {
        issues.push({ [file.check_photo ? 'checkId' : 'fileId']: file.id, original, preview });
      }
    }
    return { scope: 'local-sha256-files', examined: page.length, fieldChecks: page.filter(file => file.check_photo).length, ...results, issues,
      nextAfter: rows.length > batchLimit ? page.at(-1).id : null };
  } finally {
    await client.end();
  }
}

const { DATABASE_URL, LOCATIONQUEST_LOCAL_FILES } = process.env;
const args = process.argv.slice(2);
const validCursor = args.length === 0 || (args.length === 2 && args[0] === '--after' && uuid.test(args[1]));
if (process.env.VERCEL || !DATABASE_URL || !LOCATIONQUEST_LOCAL_FILES || !isAbsolute(LOCATIONQUEST_LOCAL_FILES) || !validCursor) {
  console.error('복원 DB 연결과 비공개 파일의 절대 경로를 지정하세요. 다음 페이지에는 --after <UUID>를 사용하세요.');
  process.exitCode = 1;
} else {
  try {
    const result = await verifySnapshot(DATABASE_URL, LOCATIONQUEST_LOCAL_FILES, args[1] ?? null);
    console.log(JSON.stringify(result));
    if (result.issues.length) process.exitCode = 2;
  } catch (error) {
    console.error('복원 사진을 검사하지 못했습니다.', error.code ?? error.name);
    process.exitCode = 1;
  }
}
