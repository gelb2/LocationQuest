"""Public pages open directly. Operator pages still require their own session."""
from contextlib import closing
from http.client import HTTPConnection
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parent.parent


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

    for path in ("/", "/game-map/index.html?city=seoul&view=3d", "/share.jpg", "/game-map/cities/seoul/tiles/index.json"):
        for method in ("GET", "HEAD"):
            status, location, _ = call(method, path)
            assert status == 200 and not location, (path, method, status, location)
    for path in ("/api/access", "/api/admin/settings/access"):
        assert call("POST", path)[0] == 404, path
    for source, target in (("/access?next=%2Fgame-map%2Findex.html%3Fcity%3Dseoul", "/game-map/index.html?city=seoul"),
                           ("/access?next=%2F%2Fexample.org", "/"), ("/access?next=%2Faccess", "/"),
                           ("/admin", "/admin/login"), ("/admin/settings", "/admin/login?next=%2Fadmin%2Fsettings")):
        status, location, _ = call("GET", source)
        assert status == 307 and location == target, (source, status, location)
    for path in ("/_next/static/../../admin", "/.well-known/../admin/settings", "/ADMIN", "/_next/static/chunks/../../../package.json"):
        status, location, _ = call("GET", path)
        assert status == 404 or (status == 307 and location.startswith("/admin/login")), (path, status, location)
    print("첫 화면과 지도를 쿠키 없이 열고 운영자 로그인과 이전 주소 처리를 확인했습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
