"""Check the production HTML script declarations and the policies sent by the BFF."""
from html.parser import HTMLParser
import re

from check_web_oidc import HOST


class Scripts(HTMLParser):
    def __init__(self, html):
        self.scripts = []
        super().__init__()
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        if tag == "script":
            self.scripts.append(dict(attrs))


def check_operator_headers(request):
    nonce_values = []
    # The operator site sends a visitor without its sign-in to its own login page, which carries the operator policies.
    status, headers, _ = request("GET", "/admin")
    assert status == 307 and {name.lower(): value for name, value in headers.items()}["location"].endswith("/admin/login"), status
    for supplied_policy in ("default-src *", "script-src 'unsafe-inline'"):
        status, headers, html = request("GET", "/admin/login", **{"Content-Security-Policy": supplied_policy})
        headers = {name.lower(): value for name, value in headers.items()}
        assert status == 200 and "운영 로그인" in html and "내 기록" not in html
        assert "no-store" in headers["cache-control"]
        assert headers["referrer-policy"] == "same-origin"  # no-referrer sends Origin: null on form POSTs
        assert all(f"{feature}=()" in headers["permissions-policy"] for feature in ("camera", "microphone", "geolocation"))
        policy = headers["content-security-policy"]
        assert "'unsafe-inline'" not in policy and "'unsafe-eval'" not in policy
        assert "frame-ancestors 'none'" in policy and "connect-src 'self'" in policy and "'strict-dynamic'" in policy
        assert "frame-src 'self'" in policy  # the building editor frames the map of this origin
        nonce = re.search(r"'nonce-([A-Za-z0-9+/=]+)'", policy).group(1)
        nonce_values.append(nonce)
        scripts = Scripts(html).scripts
        assert scripts and all(script.get("nonce") == nonce for script in scripts), scripts
    assert nonce_values[0] != nonce_values[1]

    status, headers, _ = request("GET", "/api/admin/place-submissions")
    assert status == 401
    headers = {name.lower(): value for name, value in headers.items()}
    assert "no-store" in headers["cache-control"] and "default-src 'none'" in headers["content-security-policy"]
    for path in ("/mcp", "/mcp/operator"):
        status, headers, _ = request("POST", path, body="{}", **{"Content-Type": "application/json"})
        assert status == 401 and "default-src 'none'" in {name.lower(): value for name, value in headers.items()}["content-security-policy"], (path, status)
    # The connection endpoints stop reading at their limit.
    for path, refused in (("/api/oauth/register", 413), ("/api/oauth/token", 400)):
        kind = "application/json" if refused == 413 else "application/x-www-form-urlencoded"
        assert request("POST", path, body="x" * 5000, **{"Content-Type": kind})[0] == refused, path
    status, headers, html = request("GET", "/")
    headers = {name.lower(): value for name, value in headers.items()}
    nonce = re.search(r"'nonce-([A-Za-z0-9+/=]+)'", headers["content-security-policy"]).group(1)
    assert status == 200 and all(script.get("nonce") == nonce for script in Scripts(html).scripts)
    assert "camera=()" in headers["permissions-policy"] and "geolocation=(self)" in headers["permissions-policy"] and headers["x-content-type-options"] == "nosniff"
    # Only the mission and the phone check may use the camera; links to them load the page anew.
    for path in ("/quests/00000000-0000-4000-8000-000000000000", "/check"):
        policy = {name.lower(): value for name, value in request("GET", path)[1].items()}["permissions-policy"]
        assert "camera=(self)" in policy and "geolocation=(self)" in policy, (path, policy)
    for path in ("/ranking", "/account", "/places/report", "/runs/00000000-0000-4000-8000-000000000000", "/no-such-page"):
        assert "camera=()" in {name.lower(): value for name, value in request("GET", path)[1].items()}["permissions-policy"], path
    # The visitor home made ahead at the web origin: one page for every visitor, so no nonce. A session cookie or the query the home
    # reads gets the page rendered for the request, and a request cannot mark itself as a visitor.
    seen = []
    for _ in range(2):
        status, headers, html = request("GET", "/", Host=HOST)
        headers = {name.lower(): value for name, value in headers.items()}
        policy = headers["content-security-policy"]
        assert status == 200 and "nonce-" not in policy and "script-src 'self' 'unsafe-inline';" in policy and "frame-ancestors 'none'" in policy
        assert "no-store" in headers["cache-control"] and "/game-map/index.html" in html
        seen.append(headers["x-nextjs-cache"])
    assert seen[-1] == "HIT", seen
    for extra in ({"Cookie": "lq_session=x"}, {"Cookie": "__Host-lq-session=x", "x-lq-visitor-home": "1"}):
        status, headers, _ = request("GET", "/", Host=HOST, **extra)
        headers = {name.lower(): value for name, value in headers.items()}
        assert status == 200 and "'nonce-" in headers["content-security-policy"] and "x-nextjs-cache" not in headers, extra
    for path in ("/?region=x", "/?next=/ranking"):
        assert "'nonce-" in dict((k.lower(), v) for k, v in request("GET", path, Host=HOST)[1].items())["content-security-policy"], path
    assert request("GET", "/visitor/home", Host=HOST)[0] == 404
    # Inline scripts run only on that page: every other page at the web origin, even without a session and with the mark forged,
    # gets a nonce, and nothing outside the pages allows scripts at all.
    for path in ("/ranking", "/check", "/privacy", "/location-terms", "/account", "/account/data", "/places/report",
                 "/runs/x", "/quests/x", "/admin", "/admin/places", "/./?signin=1"):
        _, headers, _ = request("GET", path, Host=HOST, **{"x-lq-visitor-home": "forged"})
        policy = dict((k.lower(), v) for k, v in headers.items())["content-security-policy"]
        assert "'nonce-" in policy and "'unsafe-inline'" not in policy.split("script-src", 1)[1].split(";", 1)[0], path
    for path in ("/api/health", "/api/places/x", "/api/admin/place-submissions", "/mcp", "/.well-known/oauth-protected-resource/mcp"):
        _, headers, _ = request("GET", path, Host=HOST, **{"x-lq-visitor-home": "forged"})
        headers = {name.lower(): value for name, value in headers.items()}
        assert headers["content-security-policy"].startswith("default-src 'none'; frame-ancestors 'none'"), path
    # HTTPS only for two years, and the referrer policy of each kind of page.
    for path, referrer in (("/", "strict-origin-when-cross-origin"), ("/ranking", "strict-origin-when-cross-origin"),
                           ("/admin", "same-origin"), ("/api/health", "strict-origin-when-cross-origin")):
        headers = {name.lower(): value for name, value in request("GET", path, Host=HOST)[1].items()}
        assert headers["strict-transport-security"] == "max-age=63072000" and headers["referrer-policy"] == referrer, path
    # The map is a file made ahead: its own scripts and workers only, framed by the same origin (the phone check). `/game-map` itself
    # is the map too, as production serves it, under the map's policy: the proxy once gave it the not-found page's.
    status, headers, html = request("GET", "/game-map")
    assert status == 200 and "/game-map/assets/" in html, (status, html[:200])
    status, headers, _ = request("GET", "/game-map/")
    assert status == 308 and {name.lower(): value for name, value in headers.items()}["location"] == "/game-map", status
    for path in ("/game-map/index.html", "/game-map/missing.html", "/game-map", "/game-map?view=3d"):
        _, headers, _ = request("GET", path)
        headers = {name.lower(): value for name, value in headers.items()}
        policy = headers["content-security-policy"]
        assert "script-src 'self';" in policy and "worker-src 'self'" in policy and "frame-ancestors 'self'" in policy, path
        assert "unsafe" not in policy.split("script-src", 1)[1].split(";", 1)[0] and "nonce-" not in policy, path
        assert headers["x-frame-options"] == "SAMEORIGIN" and "camera=()" in headers["permissions-policy"] and "geolocation=(self)" in headers["permissions-policy"]
    # The not-found page is made ahead too: inline scripts without a nonce, and no other origin. Any page answered with that policy
    # must be the not-found page itself, whatever the path looks like, and every page rendered for the request keeps its nonce.
    status, headers, missing = request("GET", "/no-such-page", Host=HOST)
    policy = dict((k.lower(), v) for k, v in headers.items())["content-security-policy"]
    assert status == 404 and "script-src 'self' 'unsafe-inline';" in policy and "nonce-" not in policy and "frame-ancestors 'none'" in policy
    assert "화면을 찾을 수 없습니다" in missing
    for path in ("/index", "//", "//ranking", "/%72anking", "/ranking/", "/RANKING", "/runs", "/quests", "/account/", "/check/",
                 "/places/report/", "/%61dmin", "/admin/../ranking", "/x/../ranking", "/places", "/visitor"):
        status, headers, html = request("GET", path, Host=HOST)
        policy = dict((k.lower(), v) for k, v in headers.items()).get("content-security-policy", "")
        if "'unsafe-inline'" in policy.split("script-src", 1)[-1].split(";", 1)[0]:
            assert status in (301, 307, 308) or html == missing, (path, status, html[:200])
        elif 200 <= status < 300:
            assert "'nonce-" in policy, (path, status, policy)
    print("운영·참가자 HTML의 요청별 nonce, 스크립트 일치, 미리 만든 방문자 첫 화면과 없는 주소 화면의 정책, 인라인 스크립트가 그 두 화면에만 허용되는지(경로 변형 16개), "
          "HSTS·Referrer 정책, API와 게임 지도의 정책 범위를 확인했습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
