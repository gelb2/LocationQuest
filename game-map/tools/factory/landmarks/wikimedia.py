# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""위키데이터·위키미디어 공용 무료 API 조회(키 없음). 결과 주소·검색어를 호출한 쪽이 장부에 적는다."""
import re
import urllib.parse
from html import unescape

from common import meters
from web import get_json

COMMONS = "https://commons.wikimedia.org/w/api.php"
WIKIDATA = "https://www.wikidata.org/w/api.php"
SKIP_TITLE = re.compile(r"interior|inside|내부|실내|exhibition|menu|food|\.svg|\.pdf|\.tif|\.ogg|\.webm|map of|logo|flag of", re.I)
GOOD_MIME = {"image/jpeg", "image/png", "image/webp"}


def wd_search(text, lang="ko", limit=5):
    d, st, url = get_json(WIKIDATA, {"action": "wbsearchentities", "search": text, "language": lang, "uselang": lang, "limit": limit, "type": "item", "format": "json"})
    return (d or {}).get("search", []), url, st


def wd_entities(ids, props="claims|labels|sitelinks|aliases|descriptions"):
    d, st, url = get_json(WIKIDATA, {"action": "wbgetentities", "ids": "|".join(ids), "props": props, "languages": "ko|en|ja", "format": "json"})
    return (d or {}).get("entities", {}), url


def claim(ent, pid):
    out = []
    for c in ent.get("claims", {}).get(pid, []):
        v = c.get("mainsnak", {}).get("datavalue", {}).get("value")
        if v is not None:
            out.append(v)
    return out


def wd_coord(ent):
    for v in claim(ent, "P625"):
        if isinstance(v, dict) and "latitude" in v:
            return [v["longitude"], v["latitude"]]
    return None


def wd_find(names, lonlat, radius=400):
    """이름들을 차례로 위키데이터에서 찾아, 좌표가 radius(m) 안인 항목을 돌려준다. (항목, 검색 기록 목록)."""
    tried = []
    for lang, text in names:
        if not text:
            continue
        found, url, st = wd_search(text, lang)
        tried.append({"query": text, "lang": lang, "url": url, "status": st, "hits": [h["id"] for h in found]})
        if not found:
            continue
        ents, _ = wd_entities([h["id"] for h in found])
        for h in found:
            e = ents.get(h["id"], {})
            c = wd_coord(e)
            if c and lonlat and meters(c, lonlat) <= radius:
                return {"id": h["id"], "entity": e, "coord": c, "matchedBy": text}, tried
    return None, tried


def file_infos(titles, width=1280):
    """File: 제목들의 주소·크기·라이선스·찍은 날짜·위치를 한 번에 받는다(50개씩)."""
    out = {}
    for i in range(0, len(titles), 40):
        chunk = titles[i:i + 40]
        d, st, url = get_json(COMMONS, {"action": "query", "format": "json", "prop": "imageinfo|coordinates", "titles": "|".join(chunk), "iiprop": "url|size|mime|extmetadata",
                                         "iiurlwidth": width, "iiextmetadatafilter": "LicenseShortName|Artist|DateTimeOriginal|DateTime|ImageDescription|Credit", "colimit": 1})
        for p in ((d or {}).get("query", {}).get("pages", {}) or {}).values():
            ii = (p.get("imageinfo") or [None])[0]
            if not ii:
                continue
            md = ii.get("extmetadata", {})
            val = lambda k: unescape(re.sub(r"<[^>]+>", "", md.get(k, {}).get("value", ""))).strip() or None
            co = (p.get("coordinates") or [None])[0]
            out[p["title"]] = {"title": p["title"], "pageUrl": "https://commons.wikimedia.org/wiki/" + urllib.parse.quote(p["title"].replace(" ", "_")), "url": ii["url"],
                               "thumb": ii.get("thumburl") or ii["url"], "w": ii["width"], "h": ii["height"], "mime": ii["mime"], "license": val("LicenseShortName"),
                               "author": val("Artist"), "date": val("DateTimeOriginal") or val("DateTime"), "desc": val("ImageDescription"),
                               "camera": [co["lon"], co["lat"]] if co else None}
    return out


def geosearch(lonlat, radius, limit=40):
    d, st, url = get_json(COMMONS, {"action": "query", "list": "geosearch", "gscoord": f"{lonlat[1]}|{lonlat[0]}", "gsradius": min(int(radius), 10000), "gsnamespace": 6,
                                     "gslimit": limit, "format": "json"})
    return [r for r in (d or {}).get("query", {}).get("geosearch", [])], url, st


def category_files(cat, limit=60):
    d, st, url = get_json(COMMONS, {"action": "query", "list": "categorymembers", "cmtitle": cat if cat.startswith("Category:") else "Category:" + cat, "cmtype": "file", "cmlimit": limit, "format": "json"})
    return [r["title"] for r in (d or {}).get("query", {}).get("categorymembers", [])], url, st


def text_search(text, limit=15):
    d, st, url = get_json(COMMONS, {"action": "query", "list": "search", "srsearch": text, "srnamespace": 6, "srlimit": limit, "format": "json"})
    blocked = d is None or "error" in (d or {})
    return [r["title"] for r in (d or {}).get("query", {}).get("search", [])], url, st, blocked
