"""Compare an older object snapshot with the recovered database and apply the missing delta."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import time

ROOT = Path(__file__).resolve().parent.parent


R2_SNAPSHOT = r"""
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { copyEvidence } from './scripts/copy-evidence.mjs';
import { evidenceStore, localStore } from './src/shared/server/evidence-store.mjs';

function binding(objects, writes = new Map()) {
  globalThis[Symbol.for('__cloudflare-context__')] = { env: { PHOTOS: {
    async get(key) {
      const bytes = objects.get(key);
      return bytes && { arrayBuffer: async () => Uint8Array.from(bytes).buffer };
    },
    async put(key, bytes, { onlyIf, httpMetadata }) {
      assert.equal(onlyIf.get('If-None-Match'), '*');
      if (objects.has(key)) return null;
      objects.set(key, Buffer.from(bytes));
      writes.set(key, httpMetadata.contentType);
      return {};
    },
  } } };
  return evidenceStore();
}

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const participant = Buffer.from('participant fixture');
const field = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
const playerPreview = Buffer.from('participant preview');
const fieldPreview = Buffer.from('field preview');
const playerPath = 'players/example.jpg', fieldPath = 'checks/example.png';
const playerPreviewPath = 'previews/' + playerPath + '.' + hash(playerPreview);
const fieldPreviewPath = 'previews/' + fieldPath + '.' + hash(fieldPreview);
const fixtures = [
  [playerPath, participant, 'image/jpeg'], [playerPreviewPath, playerPreview, 'image/jpeg'],
  [fieldPath, field, 'image/png'], [fieldPreviewPath, fieldPreview, 'image/jpeg'],
];
const samples = {
  evidence_files: { id: 'player', object_key: playerPath, hash: hash(participant), media_type: 'image/jpeg', preview: hash(playerPreview) },
  place_feature_checks: { id: 'check', object_key: fieldPath, hash: hash(field), preview: hash(fieldPreview) },
};
async function query(sql, [after]) {
  const row = samples[sql.match(/\bFROM (\w+)/u)?.[1]];
  assert.ok(row);
  if (after === null) return { rows: [row] };
  assert.equal(after, row.id);
  return { rows: [] };
}

const objects = new Map(fixtures.map(([key, bytes]) => ['evidence/' + key, bytes]));
const backup = localStore(join(process.argv[1], 'backup'));
const source = binding(objects);
const save = () => copyEvidence({ query, source, destination: backup });
assert.deepEqual(await save(), { copied: 4, kept: 0, missing: 0, changed: 0 });
for (const [key, bytes] of fixtures) assert.deepEqual(await backup.read(key), bytes);
assert.deepEqual(await save(), { copied: 0, kept: 4, missing: 0, changed: 0 });

const restored = new Map(), writes = new Map();
const destination = binding(restored, writes);
const restore = () => copyEvidence({ query, source: backup, destination });
assert.deepEqual(await restore(), { copied: 4, kept: 0, missing: 0, changed: 0 });
assert.deepEqual(restored, objects);
assert.deepEqual(writes, new Map(fixtures.map(([key, , type]) => ['evidence/' + key, type])));
assert.deepEqual(await restore(), { copied: 0, kept: 4, missing: 0, changed: 0 });

const conflict = Buffer.from('existing conflicting bytes');
restored.set('evidence/' + playerPath, conflict);
assert.deepEqual(await restore(), { copied: 0, kept: 3, missing: 0, changed: 1 });
assert.deepEqual(restored.get('evidence/' + playerPath), conflict);

const partial = localStore(join(process.argv[1], 'partial'));
await partial.create(playerPath, conflict, 'image/jpeg');
objects.delete('evidence/' + playerPreviewPath);
objects.set('evidence/' + fieldPath, Buffer.from('source hash mismatch'));
assert.deepEqual(await copyEvidence({ query, source: binding(objects), destination: partial }),
  { copied: 1, kept: 0, missing: 1, changed: 2 });
assert.deepEqual(await partial.read(playerPath), conflict);
assert.equal(await partial.read(playerPreviewPath), undefined);
assert.equal(await partial.read(fieldPath), undefined);
assert.deepEqual(await partial.read(fieldPreviewPath), fieldPreview);

const failure = new Error('R2 read failed in the fixture');
const unreadable = new Map();
unreadable.get = () => { throw failure; };
const untouched = localStore(join(process.argv[1], 'untouched'));
await assert.rejects(copyEvidence({ query, source: binding(unreadable), destination: untouched }), error => error === failure);
assert.equal(await untouched.read(playerPath), undefined);
"""


def check_r2_snapshot(guarded_node):
    with TemporaryDirectory(prefix="lq-r2-snapshot-") as folder:
        subprocess.run([*guarded_node, "--input-type=module", "-e", R2_SNAPSHOT, folder], cwd=ROOT,
                       env={"PATH": os.environ.get("PATH", os.defpath), "LQ_HOST": "cloudflare"},
                       check=True, timeout=30)
    print("R2 대역에서 원본과 미리보기 복사, 같은 파일 보존, 빈 대역으로 되돌리기, 누락과 해시 불일치를 확인했습니다.")


def check_evidence_snapshot(older_snapshot, storage, query, restored_database, guarded_node, env):
    def scan(directory, expected_exit, after=None):
        flags = ["--after", after] if after else []
        result = subprocess.run([*guarded_node, "scripts/check-evidence-integrity.mjs", *flags],
                                cwd=ROOT, env={**env, "DATABASE_URL": restored_database, "LOCATIONQUEST_LOCAL_FILES": str(directory)},
                                text=True, capture_output=True, timeout=15)
        assert result.returncode == expected_exit, (result.stdout, result.stderr)
        return json.loads(result.stdout)

    ahead = scan(older_snapshot, 2)
    assert ahead["originals"]["missing"] == ahead["previews"]["missing"] == 2
    assert len(ahead["issues"]) == 2 and ahead["nextAfter"] is None
    assert ahead["originals"]["matched"] > 0 and ahead["previews"]["matched"] > 0
    assert all(issue["original"] == issue["preview"] == "missing" for issue in ahead["issues"])

    def copy(direction, service, backup):
        result = subprocess.run([*guarded_node, "scripts/copy-evidence.mjs", direction, str(backup)], cwd=ROOT,
                                env={**env, "DATABASE_URL": restored_database, "LOCATIONQUEST_LOCAL_FILES": str(service)},
                                text=True, capture_output=True, timeout=30)
        return result.returncode, json.loads(result.stdout)

    from_time = time.perf_counter()
    code, saved = copy("save", storage, older_snapshot)
    assert code == 0 and saved["copied"] == 4 and saved["missing"] == saved["changed"] == 0, saved
    healthy = scan(older_snapshot, 0)
    assert healthy["originals"]["matched"] == ahead["originals"]["matched"] + 2
    assert healthy["previews"]["matched"] == ahead["previews"]["matched"] + 2
    assert healthy["examined"] == ahead["examined"] == healthy["originals"]["matched"]
    repair_ms = round((time.perf_counter() - from_time) * 1000)

    # The field check photos of place administrators are listed with the participants' (052).
    checks = query("SELECT count(*) FROM place_feature_checks")
    assert int(checks) > 0 and healthy["fieldChecks"] == int(checks), (checks, healthy)
    first = query("""SELECT id FROM (SELECT file_id AS id FROM evidence_files WHERE object_version ~ '^[0-9a-f]{64}$'
                      AND inspection_state <> 'removed' UNION ALL SELECT check_id FROM place_feature_checks) listed ORDER BY id LIMIT 1""")
    remaining = scan(older_snapshot, 0, after=first)
    assert remaining["examined"] == healthy["examined"] - 1

    file_id, key = query("""SELECT file_id, object_key FROM evidence_files WHERE object_version ~ '^[0-9a-f]{64}$'
                           AND inspection_state = 'ready' ORDER BY file_id LIMIT 1""").split("|")
    target = older_snapshot / key
    original = target.read_bytes()
    target.write_bytes(bytes([original[0] ^ 1]) + original[1:])
    assert copy("save", storage, older_snapshot) == (2, {"copied": 0, "kept": saved["copied"] + saved["kept"] - 1, "missing": 0, "changed": 1})
    changed = scan(older_snapshot, 2)
    assert changed["issues"] == [{"fileId": file_id, "original": "mismatch", "preview": "matched"}]
    shutil.copy2(storage / key, target)
    assert scan(older_snapshot, 0) == healthy
    empty = older_snapshot.with_name("restored-objects")
    code, restored = copy("restore", empty, older_snapshot)
    assert code == 0 and restored["copied"] == saved["copied"] + saved["kept"] and scan(empty, 0) == healthy
    # A field check photo and its preview came back with the bytes the database names.
    key, digest, preview = query("""SELECT photo_key, encode(photo_sha256, 'hex'), preview_version FROM place_feature_checks
                                    ORDER BY check_id LIMIT 1""").split("|")
    assert hashlib.sha256((empty / key).read_bytes()).hexdigest() == digest
    assert hashlib.sha256((empty / "previews" / f"{key}.{preview}").read_bytes()).hexdigest() == preview
    print(f"사진 복원 시험. 원본 {healthy['originals']['matched']}개(현장 확인 사진 {checks}개 포함)·미리보기 {healthy['previews']['matched']}개 일치. "
          f"이전 백업에서 빠진 파일 {saved['copied']}개를 {repair_ms}ms에 보완했고 빈 저장소에 {restored['copied']}개를 되돌렸습니다.")

    check_r2_snapshot(guarded_node)


if __name__ == "__main__":
    if sys.argv[1:] != ["--r2-local"]:
        raise SystemExit("합성 R2만 확인하려면 --r2-local을 붙입니다. 기존 로컬 사진 복원은 npm run check:web에서 확인합니다.")
    check_r2_snapshot(["node", "--require", str(ROOT / "verification/loopback-only.cjs")])
