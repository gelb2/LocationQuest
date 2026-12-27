# 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)
"""서울 40구역의 이름과 소유 순서.

조각 범위는 seoul/places/<구역>-landmarks.json의 tiles([동 from, 동 to, 남 from, 남 to])에서 읽는다.
한 점은 순서대로 처음 품은 구역에 들어간다(zone_landmark_pick.py의 소유 규칙. 나머지 구 30구역의 '자기 땅 조각'은
zone_split.py 산출물이 없어 쓰지 않고 상자 순서만 쓴다)."""
import json

from common import SEOUL, tile_of

TITLES = {
    "jongno": "종로·광화문", "jamsil": "잠실", "seongsu": "성수", "yeouido": "여의도", "itaewon": "이태원", "namsan": "남산(명동·남대문)",
    "gangnam": "강남역·신논현", "dongdaemun": "동대문", "hongdae": "홍대", "samseong": "삼성·코엑스", "sillim": "신림·구로디지털단지",
    "cheongnyangni": "청량리·회기", "yeongdeungpo": "영등포구청·까치산", "guui": "구의·군자", "cheonho": "천호·강변",
    "gasan": "가산디지털단지·개봉", "sangdo": "상도·효창공원앞", "seongsin": "성신여대입구·길음", "miasageori": "미아사거리·월계",
    "sadang": "사당·서울대입구", "suseo": "수서·문정", "nowon": "노원·창동", "gayang": "가양·등촌", "bongcheon": "봉천·독산",
    "yeonsinnae": "연신내·불광", "dmc": "디지털미디어시티·새절", "suyu": "수유·쌍문", "sangil": "상일동·강일", "gimpo": "김포공항·마곡나루",
    "onsu": "온수", "hagye": "하계·공릉", "gaepo": "개포동·구룡", "gwanaksan": "서울대벤처타운·서원", "gupabal": "구파발", "irwon": "일원",
    "suraksan": "노원구 -5_-15", "hongje": "홍제", "ui": "북한산우이", "gaehwa": "강서구 -32_0", "cheonggye": "서초구 청계",
}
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
