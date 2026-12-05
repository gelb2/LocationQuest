"""Trace every place of the course files to the public record in its `record` or `osm` field, and every story in
stories.csv to the source it names: its numbers, stream names and the words in its `evidence` column. Prints one line
per file, place and story. Exits with 1 when a file differs from sources.csv, a place lies farther from its record than
FAR allows, or a story says something the saved source does not.

Usage: python3 db/places/check_places.py [folder]   (the folder of records.py)
"""
import csv
from hashlib import sha256
import html
import json
import re
import sys

from build_walks import UNFIT, metres
from records import PLACES, buildings, folder, gap, layer, osm, register, text

FAR = {"bus": 0.5, "park": 1.0, "bridge": 2.0, "building": 3.0, "osm": 15.0, "gym": 15.0}  # metres a photo point may lie from its record
plain = lambda name: re.sub(r"[\s·.,()\-]|정류장$", "", name or "")
squash = lambda text: re.sub(r"\s+", "", text)
NEAR = 300  # metres within which a standard-data row is about the place


def reach(row, at):
    """Metres from the place to the nearest point of a standard-data row (its 위도·경도 pairs)."""
    points = [(float(row[key]), float(row[key[:-2] + "경도"])) for key in row if key.endswith("위도") and row[key] and row.get(key[:-2] + "경도")]
    return min((metres(point, at) for point in points), default=float("inf"))


def hashes(base):
    for entry in csv.DictReader((PLACES / "sources.csv").read_text().splitlines()):
        path = base / entry["file"]
        digest = sha256(path.read_bytes()).hexdigest() if path.exists() else None
        yield entry["file"], "없음" if not digest else "같음" if digest == entry["sha256"] else "다름 " + digest


def courses():
    for path in sorted(PLACES.glob("*.json")):
        yield path.stem, json.loads(path.read_text())


class Records:
    def __init__(self, base):
        self.base = base
        self.surveyed = [(rings[0][0], row["STT_NAM"]) for row, rings in layer(base / "15120724.bin")]
        self.listed = {}
        for row in csv.DictReader(text(base / "15067528.bin").splitlines()):
            if row["도시명"] == "경기도 광주시":
                self.listed.setdefault(row["모바일단축번호"], []).append(row)
        self.parks = {row["PNU"]: (row, rings) for row, rings in layer(base / "15120882.bin")}
        self.bridges = {row["FTR_IDN"]: (row, rings) for row, rings in layer(base / "15120675.bin")}
        self.gyms = {row["PNU"]: (row, rings) for row, rings in layer(base / "15120877.bin")}
        self.rivers = [(row["RVR_NAM"], rings) for row, rings in layer(base / "15120865.bin")]
        self.symbols = [(row["BLD_NAM"], rings[0][0]) for row, rings in layer(base / "15120682.bin") if row["BLD_NAM"]]
        self.lots, self.detail = buildings(base)
        self.osm = osm(base)
        self.register = register(base)

    def trace(self, place, record):
        """(kind, metres from the record or None, what the record says)."""
        at, (kind, key) = (place["latitude"], place["longitude"]), record.split("/", 1)
        if kind == "bus":
            listing = min(self.listed.get(key, []), key=lambda row: metres((float(row["위도"]), float(row["경도"])), at), default=None)
            point, name = min(self.surveyed, key=lambda item: metres(item[0], at))
            if not listing or UNFIT.search(listing["정류장명"]):
                return kind, None, "전국 정류장 목록에 없음"
            apart = metres((float(listing["위도"]), float(listing["경도"])), point)
            return kind, metres(point, at) if apart <= 8 else None, f"전국 목록 {listing['정류장명']}, 광주시 측량 {name}, 두 좌표 {apart:.1f}m"
        if kind == "park" and key in self.parks:
            row, rings = self.parks[key]
            return kind, gap(at, rings), "광주시 공원 " + row["PARK_NAM"]
        if kind == "bridge" and key in self.bridges:
            row, rings = self.bridges[key]
            return kind, gap(at, rings), "광주시 교량 " + row["BRG_NAM"]
        if kind == "building":
            symbol = min(self.symbols, key=lambda item: metres(item[1], at))
            nearby = f"광주시 기호건물 {symbol[0]} {metres(symbol[1], at):.0f}m"
            if key in self.lots:
                return kind, gap(at, self.lots[key]), f"국토교통부 건물 도형 {len(self.lots[key])}개, " + nearby
            if key in self.gyms:
                row, rings = self.gyms[key]
                return "gym", gap(at, rings), f"건물 도형 없음. 광주시 체육시설 {row['GYMN_NAM']} 좌표, " + nearby
            return kind, None, "건물 도형 없음, " + nearby
        if record in self.osm:
            tags, rings = self.osm[record]
            far, note = gap(at, rings), "OSM " + tags.get("name", "이름 없음")
            same = [rings for row, rings in self.bridges.values() if row["BRG_NAM"] and plain(row["BRG_NAM"]) == plain(place["name"])]
            if same and min(gap(at, rings) for rings in same) <= FAR["bridge"]:
                return "bridge", min(gap(at, rings) for rings in same), note + f" {far:.0f}m. 좌표는 같은 이름의 광주시 교량 도형"
            return "osm", far, note
        if kind == "heritage":  # 국가유산청 coordinates were read from its site and not kept. The photo point is the middle of the OSM parcel.
            middle = lambda ring: ((min(p[0] for p in ring) + max(p[0] for p in ring)) / 2, (min(p[1] for p in ring) + max(p[1] for p in ring)) / 2)
            far, parcel = min((metres(middle(rings[0]), at), name) for name, (tags, rings) in self.osm.items()
                              if rings and len(rings[0]) > 3 and rings[0][0] == rings[0][-1] and metres(rings[0][0], at) < 200)
            return "osm", far, f"OSM {parcel} 도형 가운데. 국가유산청 좌표는 저장본 없음"
        return kind, None, "로컬 자료 없음"

    def known(self, story, place, record):
        """What the source named by the story says near the place, as text."""
        at, source = (place["latitude"], place["longitude"]), story["source"]
        key = record.split("/", 1)[1]
        if source == "building":
            lots = {properties.get("pnu") for properties, ring in self.detail(at) if gap(at, [ring]) <= 15} | ({key} if record.startswith("building/") else set())
            return " ".join(f"{name} {use} {approved}" for lot in lots for name, use, approved in self.register(lot))
        if source in ("bridge", "river"):
            rows = [self.bridges[key][0]] if key in self.bridges else \
                [row for row, rings in self.bridges.values() if row["BRG_NAM"] and plain(row["BRG_NAM"]) in plain(place["name"]) and gap(at, rings) < 300]
            streams = " ".join(name for name, rings in self.rivers if gap(at, rings) < 100)  # the bridge record's river number is not the river's
            return streams + " " + " ".join(f"{row['BRG_NAM']} {row['CNT_FNS'][:4]} {float(row['TOT_LEN']):g}" for row in rows)
        if source == "park":
            rows = [self.parks[key][0]] if key in self.parks else \
                [row for row, rings in self.parks.values() if gap(at, rings) < 300 or plain(row["PARK_NAM"]).removeprefix("광주시") in story["text"]]
            return " ".join(f"{row['PARK_NAM']} {row['PARK_STA']} {row['PARK_MYU']} {round(float(row['PARK_MYU'] or 0), -4) / 10000:g}만 {row['PARK_FAC']}" for row in rows)
        if source == "gym":
            return " ".join(f"{row['GYMN_NAM']} {row['OPEN_YEAR']} {row['GYMN_FAC']}" for row, rings in self.gyms.values() if gap(at, rings) < 50)
        if source == "gis":
            return self.other(place)
        standard = {"parks": "15012890", "bridges": "15028196", "trees": "15021145", "museum": "15017323"}
        if source in standard:
            rows = json.loads((self.base / f"std-{standard[source]}.json").read_text())
            told = plain(place["name"] + story["text"])  # some rows have 0 for coordinates and are found by name
            return json.dumps([row for row in rows if reach(row, at) <= NEAR or any(plain(row.get(key)) and plain(row.get(key)) in told
                                                                                   for key in ("교량명", "공원명", "시설명", "가로수길명"))], ensure_ascii=False)
        # With the tags: a summary may sit in a meta tag. The 국가유산포털 page loads its text from a second file, `-text`.
        pages = [self.base / f"web/{source}.html", self.base / f"web/{source}-text.html"]
        return html.unescape(" ".join(page.read_text(errors="replace") for page in pages if page.exists()))

    def other(self, place):
        """Approval dates and floors that the 국토교통부 building record gives near the place."""
        at = (place["latitude"], place["longitude"])
        return " ".join(f"{p.get('name', '')} {p.get('approved', '')} {p.get('floors', '')}층" for p, ring in self.detail(at) if gap(at, [ring]) <= 15)


def check_stories(found, places):
    """Each story's numbers, stream names and evidence words must be in the source it names, and the evidence words in the story."""
    told = {row["name"]: row for row in csv.DictReader((PLACES / "stories.csv").read_text().splitlines())}
    failed = 0
    for name in told.keys() - places.keys():
        print("이야기 코스에 없는 장소", name)
        failed += 1
    for name, (course, place, record) in places.items():
        story = told.get(name)
        if not story:
            print("이야기 없음", course, name)
            continue
        text, words = story["text"], [word.strip() for word in (story["evidence"] or "").split("|") if word.strip()]
        if not story["source"].strip() or not text.strip():
            print("이야기 실패 출처나 문장이 빈 행", name)
            failed += 1
            continue
        known = found.known(story, place, record).replace(",", "")
        flat = squash(known + " " + re.sub(r"<[^>]+>", " ", known))
        claims = re.findall(r"\d[\d,.]*\d|\d|[가-힣]+천(?=[을이은])", text)
        missing = [claim for claim in claims if claim.replace(",", "") not in known] + [word for word in words if squash(word) not in flat]
        elsewhere = [claim for claim in missing if story["source"] == "building" and claim in found.other(place)]
        unrelated = [word for word in words if squash(word) not in squash(text)]
        state = "실패 확인할 사실 없음(숫자·하천 이름·근거 열이 모두 없음)" if not claims and not words else \
            "실패 이야기에 없는 근거 " + " ".join(unrelated) if unrelated else "확인" if not missing else \
            "실패 출처 다름(국토교통부 건물 정보에 있음) " + " ".join(elsewhere) if elsewhere == missing else "실패 못 찾음 " + " ".join(missing)
        failed += state != "확인"
        print("이야기", state, name, story["source"], "|", text, "|", " · ".join(words))
    return failed


def main(base):
    failed = 0
    for file, state in hashes(base):
        print("파일", state, file)
        failed += state.startswith("다름")
    found, places = Records(base), {}
    marks = {row["name"]: row for row in csv.DictReader((PLACES / "landmarks.csv").read_text().splitlines())}
    for course, area in courses():
        for place in area["places"]:
            record = place.get("osm") or place["record"]
            places.setdefault(place["name"], (course, place, record))
            kind, far, note = found.trace(place, record)
            ok = far is not None and far <= FAR[kind]
            failed += not ok and note != "로컬 자료 없음"
            row = marks.get(place["name"])
            reason = "landmarks.csv: " + row["evidence"] if row else "정류장 규칙" if kind == "bus" else "공개 사유만: " + area["publishReason"]
            print("장소", "통과" if ok else "확인 못함", course, place["name"], record, "-" if far is None else f"{far:.1f}m", note, "|", reason)
    for name, row in marks.items():
        if not row["evidence"].strip():
            print("근거 빈 행 landmarks.csv", name)
        if name not in places:
            print("코스에 없는 행 landmarks.csv", name)
    return failed + check_stories(found, places)


if __name__ == "__main__":
    sys.exit(1 if main(folder(sys.argv)) else 0)
