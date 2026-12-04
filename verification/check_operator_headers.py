"""Check the production HTML script declarations and the policies sent by the BFF."""
from html.parser import HTMLParser
import re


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
    for supplied_policy in ("default-src *", "script-src 'unsafe-inline'"):
        status, headers, html = request("GET", "/admin", **{"Content-Security-Policy": supplied_policy})
        headers = {name.lower(): value for name, value in headers.items()}
        assert status == 200 and "운영 관리" in html
        assert "no-store" in headers["cache-control"]
        assert headers["referrer-policy"] == "same-origin"  # no-referrer sends Origin: null on form POSTs
        assert all(f"{feature}=()" in headers["permissions-policy"] for feature in ("camera", "microphone", "geolocation"))
        policy = headers["content-security-policy"]
        assert "'unsafe-inline'" not in policy and "'unsafe-eval'" not in policy
        assert "frame-ancestors 'none'" in policy and "connect-src 'self'" in policy and "'strict-dynamic'" in policy
        nonce = re.search(r"'nonce-([A-Za-z0-9+/=]+)'", policy).group(1)
        nonce_values.append(nonce)
        scripts = Scripts(html).scripts
        assert scripts and all(script.get("nonce") == nonce for script in scripts), scripts
    assert nonce_values[0] != nonce_values[1]

    status, headers, _ = request("GET", "/api/admin/place-submissions")
    assert status == 401
    headers = {name.lower(): value for name, value in headers.items()}
    assert "no-store" in headers["cache-control"] and "default-src 'none'" in headers["content-security-policy"]
    status, headers, html = request("GET", "/")
    headers = {name.lower(): value for name, value in headers.items()}
    nonce = re.search(r"'nonce-([A-Za-z0-9+/=]+)'", headers["content-security-policy"]).group(1)
    assert status == 200 and all(script.get("nonce") == nonce for script in Scripts(html).scripts)
    assert "camera=(self)" in headers["permissions-policy"] and headers["x-content-type-options"] == "nosniff"
    _, headers, _ = request("GET", "/game-map/index.html")
    headers = {name.lower(): value for name, value in headers.items()}
    assert "content-security-policy" not in headers and headers["x-frame-options"] == "SAMEORIGIN"
    print("운영·참가자 HTML의 요청별 nonce, 스크립트 일치, 운영 API와 게임 지도의 정책 범위를 확인했습니다.")
