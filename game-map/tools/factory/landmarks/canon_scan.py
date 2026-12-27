# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""design/ 아래 정본 여섯 편(종로 + landmarks/ 5편)에서 명소 이름·OSM·GIS 번호·사진 출처를 읽는다.

표의 한 줄이 한 대상이다. 첫 칸이 이름이고, 그 줄과 소속 절 제목에서 OSM 번호(w123·r123·n123, 'OSM 길 123')와 GIS 번호(14자리 → 시군구-A0)를
뽑는다. 위키미디어 공용 주소는 줄·절의 참고 사진으로 모은다. 표 머리가 부위·번호 표(치수 표)이면 이름으로 세지 않는다.
사용: canon_scan.py   → seoul/factory/landmarks/canon.json"""
import json
import re
import sys

from common import HUB, OUT, write_json

DOCS = [HUB / "design/JONGNO-LANDMARKS-CANON.md", *sorted((HUB / "design/landmarks").glob("*.md"))]
NAME_HEADS = ("건물", "대상", "이름", "시설", "자리", "공연장", "구분")
SKIP_HEADS = ("부위", "번호", "사진", "항목", "높이", "구도")
OSM_ID = re.compile(r"\b([wrn])(\d{6,})\b")
OSM_WORD = re.compile(r"(?:OSM|OpenStreetMap)[^|]{0,14}?(길|관계|점|way|relation|node)\s*(\d{6,})")
GIS_ID = re.compile(r"\b(11\d{3})0{4}(\d{6})\b|\bGIS[^|\d]{0,8}(11\d{3})-?(\d{4,6})\b")
COMMONS = re.compile(r"\[([^\]]+)\]\((https://commons\.wikimedia\.org/wiki/File:[^)\s]+)\)")
LINK = re.compile(r"\[([^\]]+)\]\(([^)]+)\)")


SKIP_SECTIONS = {"정상 시설", "모형 크기와 검사 방법"}  # 부위·검사 표(이름 칸이 부품이다)
# 절 제목 하나가 건물 하나인 절. 절 안의 OSM·GIS 번호와 사진이 그 건물의 것이다.
TARGET_HEADINGS = {
    "DONGDAEMUN-CANON.md": {"동대문디자인플라자(DDP)": ["동대문디자인플라자"], "흥인지문": ["흥인지문"], "평화시장": ["평화시장"],
                            "동대문종합시장": ["동대문종합시장"], "광장시장": ["광장시장"]},
    "GANGNAM-TOWERS-CANON.md": {"삼성전자 서초사옥": ["삼성전자 서초사옥"], "삼성생명 서초타워 · 삼성화재 서초타워": ["삼성생명 서초타워", "삼성화재 서초타워"],
                                "교보타워": ["교보타워"]},
    "NAMSAN-SUMMIT-CANON.md": {"N서울타워": ["N서울타워"], "받침 건물(서울타워플라자)": ["서울타워플라자"], "남산골한옥마을": ["남산골한옥마을"],
                               "남산케이블카 하부 승차동": ["남산케이블카 하부 승차동"], "한국의집 민속극장": ["한국의집 민속극장"], "후암교회": ["후암교회"],
                               "회현체육센터": ["회현체육센터"], "남산의 초전섬유 퀼트박물관과 소슬금 갤러리": ["초전섬유 퀼트박물관", "소슬금 갤러리"]},
    "SAMSEONG-LANDMARKS-CANON.md": {"트레이드타워": ["트레이드타워"], "파르나스타워와 그랜드 인터컨티넨탈 서울 파르나스": ["파르나스타워", "그랜드 인터컨티넨탈 서울 파르나스"],
                                    "아셈타워": ["아셈타워"], "코엑스와 아티움": ["코엑스", "코엑스 신한카드 아티움"], "봉은사 진여문": ["봉은사 진여문"],
                                    "봉은사 미륵대불": ["봉은사 미륵대불"]},
    "JONGNO-LANDMARKS-CANON.md": {"광화문 부위표": ["광화문"], "서울시청과 서울도서관": ["서울시청", "서울도서관"]},
}


def clean(cell):
    return re.sub(r"\s+", " ", LINK.sub(r"\1", cell.replace("`", "").replace("**", ""))).strip()


def ids_of(text):
    osm = {("way/", "relation/", "node/")["wrn".index(k)] + n for k, n in OSM_ID.findall(text)}
    for kind, n in OSM_WORD.findall(text):
        osm.add({"길": "way/", "way": "way/", "관계": "relation/", "relation": "relation/", "점": "node/", "node": "node/"}[kind] + n)
    gis = set()
    for a, b, c, d in GIS_ID.findall(text):
        gis.add(f"{a}-{int(b)}" if a else f"{c}-{int(d)}")
    return sorted(osm), sorted(gis)


def main():
    out, current = [], None
    for doc in DOCS:
        section, head = "", None
        for line in doc.read_text().splitlines():
            if line.startswith("#"):
                section = line.lstrip("# ").strip()
                head = None
                out.append({"doc": doc.name, "section": section, "kind": "section", "osm": [], "gis": [], "commons": [], "text": ""})
                current = out[-1]
                continue
            if not line.startswith("|"):
                if current is not None and line.strip():
                    osm, gis = ids_of(line)
                    current["osm"] = sorted(set(current["osm"]) | set(osm))
                    current["gis"] = sorted(set(current["gis"]) | set(gis))
                    current["commons"] += [{"title": t, "url": u} for t, u in COMMONS.findall(line)]
                    current["text"] = (current["text"] + " " + line.strip())[:600]
                continue
            cells = [c.strip() for c in line.strip().strip("|").split("|")]
            if set("".join(cells)) <= set("-: "):
                continue
            if head is None:
                head = [clean(c) for c in cells]
                continue
            name = clean(cells[0])
            osm, gis = ids_of(line)
            commons = [{"title": t, "url": u} for t, u in COMMONS.findall(line)]
            named = any(head[0].startswith(h) for h in NAME_HEADS) and not any(head[0].startswith(h) for h in SKIP_HEADS)
            if commons and not named:
                # 사진 표: 번호 칸이 이름이 아니므로 절의 참고 사진으로 붙인다.
                for e in reversed(out):
                    if e["kind"] == "section" and e["doc"] == doc.name:
                        e["commons"] += commons
                        break
                continue
            if section in SKIP_SECTIONS:
                continue
            if not named or not name:
                for e in reversed(out):
                    if e["kind"] == "section" and e["doc"] == doc.name:
                        e["osm"] = sorted(set(e["osm"]) | set(osm))
                        e["gis"] = sorted(set(e["gis"]) | set(gis))
                        break
                continue
            out.append({"doc": doc.name, "section": section, "kind": "row", "name": name, "osm": osm, "gis": gis, "commons": commons,
                        "text": clean(" ".join(cells[1:]))[:300]})
    for e in [e for e in out if e["kind"] == "section"]:
        for name in TARGET_HEADINGS.get(e["doc"], {}).get(e["section"], []):
            out.append({"doc": e["doc"], "section": e["section"], "kind": "row", "name": name, "osm": e["osm"], "gis": e["gis"],
                        "commons": e["commons"], "text": e["text"][:300], "fromHeading": True})
    sections = [e for e in out if e["kind"] == "section" and (e["commons"] or e["osm"] or e["gis"])]
    rows = [e for e in out if e["kind"] == "row"]
    write_json(OUT / "canon.json", {"docs": [d.name for d in DOCS], "rows": rows, "sections": sections})
    print(json.dumps({"docs": len(DOCS), "rows": len(rows), "sections": len(sections), "commonsUrls": sum(len(e["commons"]) for e in out)}, ensure_ascii=False))


if __name__ == "__main__":
    sys.exit(main())
