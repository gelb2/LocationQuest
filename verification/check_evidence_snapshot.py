"""Compare an older object snapshot with the recovered database and apply the missing delta."""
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

    first = query("""SELECT file_id FROM evidence_files WHERE object_version ~ '^[0-9a-f]{64}$'
                      AND inspection_state <> 'removed' ORDER BY file_id LIMIT 1""")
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
    print(f"사진 복원 시험. 원본 {healthy['originals']['matched']}개·미리보기 {healthy['previews']['matched']}개 일치. "
          f"이전 백업에서 빠진 파일 {saved['copied']}개를 {repair_ms}ms에 보완했고 빈 저장소에 {restored['copied']}개를 되돌렸습니다.")
