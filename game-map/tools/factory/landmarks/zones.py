# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""서울 40구역의 이름과 소유 순서.

조각 범위는 seoul/places/<구역>-landmarks.json의 tiles([동 from, 동 to, 남 from, 남 to])에서 읽는다.
한 점은 순서대로 처음 품은 구역에 들어간다(zone_landmark_pick.py의 소유 규칙. 나머지 구 30구역의 '자기 땅 조각'은
zone_split.py 산출물이 없어 쓰지 않고 상자 순서만 쓴다)."""
import json
from pathlib import Path

from common import SEOUL, tile_of

TITLES = json.loads((Path(__file__).resolve().parents[3] / "geodata/cities/seoul/landmark-zones.json").read_text(encoding="utf-8"))
FIRST = ["jongno", "jamsil", "seongsu", "yeouido", "itaewon", "namsan", "gangnam", "dongdaemun", "hongdae", "samseong"]


def load():
    boxes = {}
    for f in (SEOUL / "places").glob("*-landmarks.json"):
        d = json.loads(f.read_text())
        boxes[d["zone"]] = d["tiles"]
    order = FIRST + sorted(z for z in boxes if z not in FIRST)
    return order, boxes


ORDER, BOXES = load()


def zone_of(lonlat):
    try:
        e, s = tile_of(*lonlat)
    except (OverflowError, ValueError, TypeError):
        return None
    for z in ORDER:
        e0, e1, s0, s1 = BOXES[z]
        if e0 <= e <= e1 and s0 <= s <= s1:
            return z
    return None
