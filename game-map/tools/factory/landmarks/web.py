# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""무료 공개 API 호출 공통부: 신원 표시 헤더, 호출 간격, 한도 초과 재시도, 호출 기록."""
import json
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone

UA = "LocationQuestFactory/1.0 (Seoul landmark reference lookup; contact via project repository)"
GAP = {"commons.wikimedia.org": 1.2, "www.wikidata.org": 0.8, "ko.wikipedia.org": 0.8, "en.wikipedia.org": 0.8, "www.khs.go.kr": 0.6}
_last = {}
TRACE = []  # (주소, 상태, 오류 여부): 호출한 쪽이 단계마다 비우고 읽는다


def now():
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def get(url, params=None, tries=5, binary=False, timeout=40):
    """GET 한 번. 같은 호스트는 간격을 두고, 429·5xx·'search too busy'는 늘려 가며 다시 한다. (본문, 상태 코드, 최종 주소)를 돌려준다."""
    if params:
        url += ("&" if "?" in url else "?") + urllib.parse.urlencode(params)
    host = urllib.parse.urlparse(url).netloc
    for n in range(tries):
        wait = GAP.get(host, 0.5) - (time.time() - _last.get(host, 0))
        if wait > 0:
            time.sleep(wait)
        _last[host] = time.time()
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "ko,en;q=0.8"})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                body = r.read()
                TRACE.append([url, r.status, False])
                if not binary:
                    body = body.decode("utf-8", "replace")
                    if "too-busy" in body[:300] or "cirrussearch-too-busy" in body[:300]:
                        time.sleep(4 * (n + 1))
                        continue
                return body, r.status, r.geturl()
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503, 504):
                time.sleep(5 * (n + 1))
                continue
            TRACE.append([url, e.code, True])
            return "", e.code, url
        except Exception:
            time.sleep(3 * (n + 1))
    TRACE.append([url, 0, True])
    return "", 0, url


def get_json(url, params=None, **kw):
    body, status, final = get(url, params, **kw)
    try:
        d = json.loads(body)
        if isinstance(d, dict) and "error" in d and TRACE:
            TRACE[-1][2] = True
        return d, status, final
    except Exception:
        if TRACE:
            TRACE[-1][2] = True
        return None, status, final


def trace_take():
    """직전 단계의 호출 기록을 (본 주소 목록, 오류 문장 또는 None)으로 비우며 돌려준다."""
    seen, errs = [], []
    for url, st, bad in TRACE:
        if url not in seen:
            seen.append(url)
        if bad or st != 200:
            errs.append(f"{st} {url}")
    TRACE.clear()
    return seen, ("; ".join(errs[:5]) if errs else None)
