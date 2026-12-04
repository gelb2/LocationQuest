"""Exercise the native inspection worker and production review routes with synthetic images."""
import hashlib
import json
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parent.parent


def check_evidence_review(request, query, writes, origin, cookie, guarded_node, app_env, create_fixture):
    cases = {
        "plain": ("absent", "원본 EXIF 없음"),
        "malformed-exif": ("unreadable", "원본 EXIF를 읽을 수 없습니다."),
        "rotated": ("present", "원본 EXIF 있음"),
        "mirrored": ("present", "원본 EXIF 있음"),
        "png": ("not_applicable", "원본 EXIF 검사 대상 아님"),
        "damaged": ("absent", "사진 파일을 읽을 수 없습니다."),
    }
    storage = Path(app_env["LOCATIONQUEST_LOCAL_FILES"])
    storage.mkdir(mode=0o700, exist_ok=True)
    fixtures = storage.parent / "evidence-fixtures"
    fixtures.mkdir(mode=0o700)
    subprocess.run([*guarded_node, "verification/check-evidence-image.mjs", str(fixtures)], cwd=ROOT, env=app_env,
                   check=True, timeout=35)

    submissions = {}
    for name in cases:
        image = (fixtures / name).read_bytes()
        _, submission, _ = create_fixture(query, "web-exif-" + name, image=image)
        file_id, object_key = query(f"SELECT file_id, object_key FROM evidence_files WHERE submission_id = '{submission}'").split("|")
        (storage / object_key).write_bytes(image)
        submissions[name] = (submission, file_id)

    before = writes()
    outcomes = {"ready": 0, "bad_file": 0, "retry": 0, "stale": 0}
    for _ in range(2):
        counts = json.loads(subprocess.check_output([*guarded_node, "scripts/process-evidence-jobs.mjs"],
                                                    cwd=ROOT, env=app_env, text=True, timeout=15))
        for result, count in counts.items():
            outcomes[result] += count
    assert outcomes == {"ready": 5, "bad_file": 1, "retry": 0, "stale": 0}
    assert writes() - before == 3 * len(cases), "Each job leases, finishes, and updates one file row"

    for name, (expected_exif, label) in cases.items():
        submission, file_id = submissions[name]
        page = "/admin/submissions/" + submission
        preview = "/api/evidence/" + file_id + "/preview"
        status, exif, digest = query(f"""
            SELECT inspection_state, exif_status, coalesce(preview_version, '')
            FROM evidence_files WHERE file_id = '{file_id}'
        """).split("|")
        assert exif == expected_exif
        assert request("GET", page)[0] == 404
        page_status, _, html = request("GET", page, Cookie=cookie)
        assert page_status == 200 and label in html
        assert request("GET", preview)[0] == 401
        preview_status, headers, image = request("GET", preview, Cookie=cookie, raw=True)
        if name == "damaged":
            assert (status, preview_status, digest) == ("bad_file", 404, "")
            assert '<option value="needs_resubmission"' in html and '<option value="approved"' not in html
            assert 'class="review-image"' not in html
        else:
            assert (status, preview_status) == ("ready", 200)
            assert '<option value="approved"' in html
            assert hashlib.sha256(image).hexdigest() == digest
            assert {key.lower(): value for key, value in headers.items()}["cache-control"] == "private, no-store"

    submission, _ = submissions["plain"]
    status, _, _ = request("POST", "/api/admin/submissions/" + submission + "/review", Origin=origin, Cookie=cookie,
                           body=json.dumps({"stateVersion": 2, "decision": "approved", "reason": "사진 조건 확인"}),
                           **{"Idempotency-Key": "exif-absent-approved", "Content-Type": "application/json"})
    assert status == 201
    print("사진 검사 6건에서 파일 행을 각각 한 번 수정했습니다. 운영자 EXIF 표시와 비공개 미리보기, EXIF 없는 사진 승인, 손상 사진 재촬영을 확인했습니다.")
