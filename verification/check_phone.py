"""Try the phone check with a photo the server keeps only for the inspection, then run the whole screen in Chrome."""
import json
import os
from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parent.parent


def check_phone(request, writes, origin, photo, covered, storage, query, browser_env=None):
    files = lambda: {path for path in storage.rglob("*") if path.is_file()}
    kept, before = files(), writes()

    def send(body, network="203.0.113.20", **headers):
        status, _, text = request("POST", "/api/check", body=body, **{"Origin": origin, "X-Forwarded-For": network, **headers})
        return status, json.loads(text)

    assert send(photo) == (200, {"readable": True, "blank": False})
    assert send(covered) == (200, {"readable": True, "blank": True})
    assert send(b"\xff\xd8\xffbroken") == (200, {"readable": False, "blank": False})
    assert send(b"not a photo")[0] == 415
    assert send(photo, Origin="http://outside.invalid")[0] == 403
    # One network may try 2,000 times an hour, so 1,000 phones of a carrier fit; the next network is counted apart.
    # [같은 통신망의 상한](../INFRASTRUCTURE-MIGRATION-CANON.md#같은-통신망의-상한)
    mark = query("SELECT clock_timestamp() + interval '1 hour'")
    assert [send(b"not a photo", "203.0.113.21")[0] for _ in range(3)] == [415] * 3
    assert query(f"SELECT string_agg(used::text, ',') FROM request_counts WHERE ends_at > '{mark}'") == "3"
    query(f"UPDATE request_counts SET used = 1999 WHERE ends_at > '{mark}'")
    assert [send(b"not a photo", "203.0.113.21")[0] for _ in range(2)] == [415, 429]
    assert send(b"not a photo", "203.0.113.22")[0] == 415
    # Behind a sign-in the browser needs the cookie to read the manifest, or the app cannot be installed.
    manifest = lambda page: re.findall(r'<link rel="manifest"[^>]*>', request("GET", page)[2])
    assert ["use-credentials" in link for link in manifest("/")] == [True] and manifest("/admin") == []
    if os.environ.get("LOCATIONQUEST_TEST_BROWSER") == "1":
        subprocess.run(["node", "verification/check-phone.mjs", origin], cwd=ROOT, env=browser_env, check=True, timeout=120)
    assert files() == kept and writes() == before, "The phone check left a photo or a mission record"
    print("휴대폰 점검의 사진을 저장하고 검사한 뒤 파일과 미션 기록이 남지 않았습니다. 한 통신망에서 한 시간에 2,000번까지 받고 다음 통신망은 따로 셌습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
