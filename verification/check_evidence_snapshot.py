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

    from_time = time.perf_counter()
    restored_files = 0
    restored_bytes = 0
    for issue in ahead["issues"]:
        key, version = query(f"SELECT object_key, preview_version FROM evidence_files WHERE file_id = '{issue['fileId']}'").split("|")
        for relative in (Path(key), Path("previews") / (key + "." + version)):
            missing = older_snapshot / relative
            assert not missing.exists()
            source = storage / relative
            shutil.copy2(source, missing)
            restored_files += 1
            restored_bytes += source.stat().st_size

    healthy = scan(older_snapshot, 0)
    assert healthy["originals"]["matched"] == ahead["originals"]["matched"] + 2
    assert healthy["previews"]["matched"] == ahead["previews"]["matched"] + 2
    assert healthy["examined"] == ahead["examined"] == healthy["originals"]["matched"]
    repair_ms = round((time.perf_counter() - from_time) * 1000)

    first = query("SELECT file_id FROM evidence_files WHERE object_version ~ '^[0-9a-f]{64}$' ORDER BY file_id LIMIT 1")
    remaining = scan(older_snapshot, 0, after=first)
    assert remaining["examined"] == healthy["examined"] - 1

    file_id, key = query("""SELECT file_id, object_key FROM evidence_files WHERE object_version ~ '^[0-9a-f]{64}$'
                           AND inspection_state = 'ready' ORDER BY file_id LIMIT 1""").split("|")
    target = older_snapshot / key
    original = target.read_bytes()
    target.write_bytes(bytes([original[0] ^ 1]) + original[1:])
    changed = scan(older_snapshot, 2)
    assert changed["issues"] == [{"fileId": file_id, "original": "mismatch", "preview": "matched"}]
    shutil.copy2(storage / key, target)
    assert scan(older_snapshot, 0) == healthy
    print(f"사진 복원 시험. 원본 {healthy['originals']['matched']}개·미리보기 {healthy['previews']['matched']}개 일치. "
          f"이전 사진 백업에서 빠진 파일 {restored_files}개·{restored_bytes}바이트를 보완하고 {repair_ms}ms에 재검사했습니다.")
