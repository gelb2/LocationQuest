"""Compare an older object snapshot with the recovered database and apply the missing delta."""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import time

ROOT = Path(__file__).resolve().parent.parent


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


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
