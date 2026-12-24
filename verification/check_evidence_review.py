"""Exercise the native inspection worker and production review routes with synthetic images."""
import hashlib
import json
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parent.parent


def check_evidence_review(request, query, writes, origin, cookie, guarded_node, app_env, create_fixture):
    cases = {
        "unsupported": ("", "사진 파일을 읽을 수 없습니다.", False),
        "too-large": ("", "사진 파일을 읽을 수 없습니다.", False),
        "plain": ("absent", "원본 EXIF 없음", True),
        "malformed-exif": ("unreadable", "원본 EXIF를 읽을 수 없습니다.", True),
        "rotated": ("present", "원본 EXIF 있음", True),
        "mirrored": ("present", "원본 EXIF 있음", True),
        "png": ("not_applicable", "원본 EXIF 검사 대상 아님", True),
        "damaged": ("absent", "사진 파일을 읽을 수 없습니다.", False),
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
    outcomes = json.loads(subprocess.check_output([*guarded_node, "scripts/process-evidence-jobs.mjs"],
                                                  cwd=ROOT, env=app_env, text=True, timeout=15))
    assert outcomes == {"ready": 5, "bad_file": 3, "retry": 0, "stale": 0}
    assert writes() - before == 3 * len(cases), "Each job leases, finishes, and updates one file row"

    for name, (expected_exif, label, ready) in cases.items():
        submission, file_id = submissions[name]
        page = "/admin/submissions/" + submission
        preview = "/api/evidence/" + file_id + "/preview"
        status, exif, digest = query(f"""
            SELECT inspection_state, exif_status, coalesce(preview_version, '')
            FROM evidence_files WHERE file_id = '{file_id}'
        """).split("|")
        assert exif == expected_exif
        assert request("GET", page)[0] == 307  # Without the operator sign-in: to /admin/login
        page_status, _, html = request("GET", page, Cookie=cookie)
        assert page_status == 200 and label in html
        assert request("GET", preview)[0] == 401
        preview_status, headers, image = request("GET", preview, Cookie=cookie, raw=True)
        if not ready:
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
    print("사진 8건을 한 번에 처리했습니다. 검사 결과는 파일당 한 행에 저장했고 실패 파일 3건과 정상 파일 5건을 구분했습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
