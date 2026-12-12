"""Trace the built game's static assets through the exact server origin."""
import argparse
from html.parser import HTMLParser
from http.client import HTTPConnection
import json
import os
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public/game-map"
MAP = "/game-map/index.html"
CACHE_CONTROL = "private, no-store"


class EntryAssets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = {"scripts": [], "styles": [], "preloads": []}

    def handle_starttag(self, tag, attributes):
        fields = dict(attributes)
        if tag == "script" and fields.get("type") == "module":
            self.links["scripts"].append(fields["src"])
        if tag == "link" and fields.get("rel") in ("stylesheet", "modulepreload"):
            kind = "styles" if fields["rel"] == "stylesheet" else "preloads"
            self.links[kind].append(fields["href"])


def header(headers, name):
    return next((value for key, value in headers.items() if key.lower() == name), "")


def check_map_bundle(request, html):
    parser = EntryAssets()
    parser.feed(html)
    for kind, urls in parser.links.items():
        assert urls, f"지도 HTML의 {kind} 진입 파일이 없습니다."
        for url in urls:
            target = urlsplit(url)
            assert not any((target.scheme, target.netloc, target.query, target.fragment))
            assert url.startswith("/game-map/assets/") and Path(url).parent == Path("/game-map/assets")

    files = sorted(PUBLIC.joinpath("assets").glob("*"))
    sources = {"/game-map/assets/" + item.name: item for item in files if item.suffix in (".js", ".css")}
    for urls in parser.links.values():
        assert all(url in sources for url in urls), f"현재 HTML과 빌드가 다릅니다: {urls}"

    for address, path in sources.items():
        status, headers, payload = request("GET", address, raw=True)
        mime = next(value for key, value in headers.items() if key.lower() == "content-type").split(";")[0]
        allowed = {"text/css"} if path.suffix == ".css" else {"application/javascript", "text/javascript"}
        assert status == 200 and mime in allowed and payload == path.read_bytes(), (
            f"{address}: HTTP {status}, {mime}. 빌드 시점의 파일이 이 서버에서 열리지 않습니다."
        )
        assert header(headers, "cache-control") == CACHE_CONTROL, f"{address}: 보호된 스크립트를 캐시에 저장하는 헤더입니다."

    # 파일 이름이 고정돼 있거나 내용 해시를 포함해도 같은 접근·캐시 정책을 쓴다.
    # [지도 조각 전달](../INFRASTRUCTURE-MIGRATION-CANON.md#지도-조각-전달)
    fixed = [MAP]
    for manifest in sorted(PUBLIC.glob("*/*/manifest.json")):
        base = "/" + manifest.parent.relative_to(PUBLIC.parent).as_posix() + "/"
        for layer in json.loads(manifest.read_text())["layers"].values():
            status, headers, _ = request("GET", base + layer["file"], raw=True)
            assert status == 200 and header(headers, "cache-control") == CACHE_CONTROL, f"{base}{layer['file']}: {status} {headers}"
        fixed.append(base + "manifest.json")
    # Another city's files sit under cities/<city>/ with the same rules as Gwangju's: the same policy, the same answer without the
    # access cookie (check-web), no cache. [도시별 지도 자료](../INFRASTRUCTURE-MIGRATION-CANON.md#도시별-지도-자료)
    policy = lambda headers: (header(headers, "content-security-policy"), header(headers, "permissions-policy"), header(headers, "cache-control"))
    _, gwangju, _ = request("GET", "/game-map/tiles/index.json", raw=True)
    for city in sorted(PUBLIC.glob("cities/*/")):
        listed = [city / "tiles/index.json", city / "tiles/areas.json", *sorted(city.glob("data/*/manifest.json"))]
        for path in [path for path in listed if path.exists()]:
            address = "/" + path.relative_to(PUBLIC.parent).as_posix()
            status, headers, payload = request("GET", address, raw=True)
            assert status == 200 and payload == path.read_bytes() and policy(headers) == policy(gwangju), f"{address}: {status} {policy(headers)}"
    # The far ground seen from above names its parts by content in far/ground.json.
    far = json.loads(PUBLIC.joinpath("far/ground.json").read_text())
    for part in ("heights", "picture", "boxes"):
        address = "/game-map/far/" + far[part]["file"]
        status, headers, _ = request("GET", address, raw=True)
        assert status == 200 and header(headers, "cache-control") == CACHE_CONTROL, f"{address}: {status} {headers}"
    fixed.append("/game-map/far/ground.json")
    for address in fixed:
        status, headers, _ = request("GET", address, raw=True)
        assert status == 200 and header(headers, "cache-control") == CACHE_CONTROL, f"{address}: 보호된 파일을 캐시에 저장하는 헤더입니다."
    assert any(path.name.startswith("explorer-") for path in sources.values())
    assert any(path.name.startswith("webgl-resources-") for path in sources.values())
    return len(sources)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("origin", help="http://127.0.0.1:PORT")
    args = parser.parse_args()
    address = urlsplit(args.origin)
    if address.scheme != "http" or address.hostname != "127.0.0.1" or not address.port or address.path not in ("", "/"):
        parser.error("서버는 http://127.0.0.1:PORT 주소여야 합니다.")

    cookie = os.environ.get("LOCATIONQUEST_TEST_ACCESS_COOKIE")
    if not cookie:
        parser.error("로컬 검증에서 발급받은 쿠키를 LOCATIONQUEST_TEST_ACCESS_COOKIE에 넣으세요.")

    def request(method, path, raw=False):
        connection = HTTPConnection("127.0.0.1", address.port, timeout=4)
        try:
            connection.request(method, path, headers={"Cookie": cookie})
            response = connection.getresponse()
            payload = response.read()
            return response.status, dict(response.getheaders()), payload if raw else payload.decode()
        finally:
            connection.close()

    status, _, html = request("GET", MAP)
    assert status == 200
    print(f"지도 HTML과 스크립트·스타일 {check_map_bundle(request, html)}개가 같은 빌드에서 응답했습니다.")
