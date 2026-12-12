"""Requests that tried to get past the access gate on 2026-12-13, kept as a regression check. [보안 시험 기록](../records/SECURITY-PROBE-20261213.md)"""
from contextlib import closing
from http.client import HTTPConnection
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parent.parent
# Without the access cookie each of these must stop at the gate (401 or the input screen) or find nothing (404), or be told to drop
# the doubled or trailing slash (308) and meet the gate there. None may answer 200.
GATE = {
    "/api/rankings": 401, "/API/rankings": 307, "/%61pi/rankings": 307, "/api/rankings;x": 401,
    "//api/rankings": 308, "/api//rankings": 308, "/api/rankings/": 308,
    "/_next/static/../../api/rankings": 401, "/_next/static/%2e%2e/%2e%2e/api/rankings": 401, "/_next/static/..%2f..%2fapi%2frankings": 404,
    "/.well-known/../api/rankings": 401, "/.well-known/%2e%2e/api/rankings": 401, "/.well-known/..%2fapi/rankings": 404,
    "/api/health/../rankings": 401, "/api/access/../rankings": 401, "/api/access%2f..%2frankings": 401, "/mcp/../api/rankings": 401,
    "/favicon.ico/../api/rankings": 401, "/api/oauth/token/../../rankings": 401,
    "/_next/static/../../game-map/index.html": 401, "/.well-known/../game-map/index.html": 401,
    "/_next/static/../../admin": 307, "/.well-known/../admin/settings": 307, "/ADMIN": 307,
    "/_next/static/../../game-map/cities/seoul/tiles/index.json": 401, "/game-map/cities/Seoul/x.json": 401,
    "/_next/image?url=/share.jpg&w=64&q=75": 401, "/_next/static/chunks/../../../package.json": 401,
}


def check_security_probe(port):
    for test, conditions in (("check-map-store-request.test.mjs", []), ("check-site-access.test.mjs", ["--conditions=react-server"])):
        subprocess.run(["node", *conditions, "--test", "--test-reporter=dot", "verification/" + test], cwd=ROOT, check=True, timeout=60)

    def call(method, path, **headers):
        with closing(HTTPConnection("127.0.0.1", port, timeout=5)) as client:
            client.putrequest(method, path, skip_accept_encoding=True)
            for name, value in headers.items():
                client.putheader(name, value)
            client.endheaders()
            response = client.getresponse()
            return response.status, response.getheader("location") or "", response.read()

    for path, expected in GATE.items():
        status, location, _ = call("GET", path)
        assert status == expected, (path, status, expected)
        assert status != 307 or location.startswith("/access?next="), (path, location)
    # The bypass header of an earlier Next.js (CVE-2025-29927) and the methods besides GET.
    for header in ("middleware:middleware:middleware:middleware:middleware", "src/proxy:src/proxy:src/proxy:src/proxy:src/proxy",
                   "proxy:proxy:proxy:proxy:proxy"):
        assert call("GET", "/api/rankings", **{"x-middleware-subrequest": header})[0] == 401, header
    for method in ("HEAD", "OPTIONS", "PUT", "PATCH", "DELETE", "POST"):
        assert call(method, "/api/rankings")[0] == 401, method
    assert call("HEAD", "/admin/settings")[0] == 307
    # The gate's redirect stays on this site whatever Host or forwarded host the request names.
    for headers in ({"X-Forwarded-Host": "evil.example"}, {"X-Forwarded-Host": "evil.example", "X-Forwarded-Proto": "https"}):
        assert call("GET", "/admin", **headers)[1] == "/access?next=%2Fadmin", headers
    print(f"접근 암호 없이 보낸 우회 경로 {len(GATE)}개, 미들웨어 우회 헤더 3개, GET 밖의 방법 6개가 모두 관문에서 멈췄습니다.")
