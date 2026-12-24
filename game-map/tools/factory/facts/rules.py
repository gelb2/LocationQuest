"""Which source wins for each fact of a building, and when a value counts as wrong so the next source is used.

The order of the sources is the order of the lists. A value that is empty or fails its test is dropped with the reason named
here (the reason ids are what the output keeps), and the next source's value is tried. Nothing here is specific to a district.

The height and floor tests continue the rule of tools/geography/official_buildings.py: a height
is kept when it fits the floors (2.6 m a floor at least, 5.5 m a floor plus 2 m at most, 70 m at most for a building type with
tall storeys), and a register height is taken only for a building the register row identifies."""
import json
import math
import re
from datetime import date
from pathlib import Path

TODAY = date(2026, 12, 19)
EARLIEST_YEAR = 1390

# Sources, best first. A name is the key of the candidate's "source".
PRIORITY = {
    "outline": ("vworld", "ngii", "osm"),
    "height_m": ("vworld", "register", "osm"),
    "floors": ("vworld", "register", "ngii", "osm"),
    "basement_floors": ("vworld", "register", "osm"),
    "use": ("vworld", "register", "osm", "planning"),
    "structure": ("vworld", "register", "osm"),
    "year": ("vworld", "register", "osm"),
    "name": ("vworld", "register", "ngii", "osm", "poi", "shops"),
    "roof_shape": ("osm", "register"),
    "roof_material": ("register", "osm"),
    "roof_color": ("osm",),
    "wall_color": ("osm",),
    "wall_material": ("osm", "register"),
    "address_road": ("register", "shops", "osm"),
    "address_lot": ("vworld", "register"),
}
SOURCE_LABEL = {
    "vworld": "국토교통부 GIS건물통합정보 AL_D010_11_20261209 (V-World)",
    "register": "서울시 건축물대장 표제부 OA-22424 · 기본개요 OA-22422",
    "ngii": "국토지리정보원 연속수치지도 1/5000 건물 N3A_B0010000 (2024)",
    "osm": "OpenStreetMap 서울 seoul-261211.osm.pbf",
    "shops": "소상공인시장진흥공단 상가(상권)정보 15083033 (2026-09)",
    "poi": "서울시 문화공간 OA-15487 · 야경명소 OA-22579 · 시설물 OA-21698 · 표준데이터 · 역사마스터 OA-21232",
    "planning": "서울시 도시계획시설(공공·문화체육시설) OA-20961",
    "entrance": "서울시 보행자·차량 출입구 OA-21699 · OA-21700",
}

# What a field may be called when it is empty.
EMPTY_NAMES = {"", "-", ".", "..", "없음", "무명", "미정", "미상", "미확인", "해당없음", "해당 없음", "공란", "null", "none", "n/a", "unknown", "건물", "(없음)", "기타"}
BLOCK_NAME = re.compile(r"^(제?\s*\d+|[가-힣A-Za-z]|[0-9A-Za-z가-힣]{1,2})\s*(동|호|관|채|층)?$")
BLOCK_ONLY = re.compile(r"^(제?\d+|[가-힣A-Za-z]|\d+-\d+)\s*동$")


def finite(value):
    return isinstance(value, (int, float)) and math.isfinite(value)


# The thresholds live in thresholds.json with the measurement that set them (EDITOR-PLAN 4.3 takes the digital map's floors at 0.9; the
# measured overlap of matched pairs has a median of 0.82, so the adoption threshold is 0.7).
THRESHOLDS = json.loads((Path(__file__).with_name("thresholds.json")).read_text())
NGII_ADOPT = THRESHOLDS["ngii_adopt"]
NGII_CROSSCHECK = THRESHOLDS["ngii_crosscheck"]
OUTLINE_DIFFERS = THRESHOLDS["outline_differs"]
TALL_BUILDING_M = THRESHOLDS["tall_building_m"]
SQUASHED_FLOORS = THRESHOLDS["squashed_floors"]
SQUASHED_STOREY_M = THRESHOLDS["squashed_storey_m"]

HOUSING = ("단독주택", "공동주택", "숙박시설")
OFFICE = ("제1종근린생활시설", "제2종근린생활시설", "업무시설", "의료시설", "교육연구시설")
TALL = ("판매시설", "문화및집회시설", "종교시설", "운동시설", "공장", "창고시설", "자동차관련시설")


def ratio_range(floors, use=""):
    """(low, high) metres a floor may be, by use (EDITOR-PLAN 4.3). A one-floor building of any use: 2.2 ~ 30.
    A use the table does not list takes the widest range of the table, 2.3 ~ 18."""
    if floors == 1:
        return 2.2, 30.0
    if use in HOUSING:
        return 2.3, 4.5
    if use in OFFICE:
        return 2.6, 6.0
    if use in TALL:
        return 2.6, 18.0
    return 2.3, 18.0


def height_reason(value, floors=None, use=""):
    """Why a height is wrong, or None. Ids: not_a_number, zero_or_negative, too_high, floors_mismatch."""
    if not finite(value):
        return "not_a_number"
    if value <= 0:
        return "zero_or_negative"
    if value > 560:
        return "too_high"
    if floors and floors > 0:
        low, high = ratio_range(floors, use)
        if not low <= value / floors <= high:
            return "floors_mismatch"
    return None


def squashed(height, floors):
    """Whether a height and a floor count cannot belong to one building: five floors or more, each less than 2 m. The building code asks for a
    ceiling of 2.1 m in a living room, and the slab comes on top."""
    return bool(height and floors) and floors >= SQUASHED_FLOORS and height / floors < SQUASHED_STOREY_M


def floors_reason(value, top_shop_floor=0):
    """Ids: not_a_number, zero_or_negative, not_whole, too_many (over 130), below_shop_floor."""
    if not finite(value):
        return "not_a_number"
    if value <= 0:
        return "zero_or_negative"
    if value != int(value):
        return "not_whole"
    if value > 130:
        return "too_many"
    if top_shop_floor and value < top_shop_floor:
        return "below_shop_floor"
    return None


def basement_reason(value):
    if not finite(value):
        return "not_a_number"
    if value <= 0:
        return "zero_or_negative"
    if value > 14 or value != int(value):
        return "too_many"
    return None


def parse_date(text):
    """date or None from 'YYYY-MM-DD', 'YYYYMMDD', 'YYYY-MM', 'YYYY'."""
    text = (text or "").strip()
    match = re.fullmatch(r"(\d{4})[-./]?(\d{2})?[-./]?(\d{2})?", text)
    if not match:
        return None
    year, month, day = int(match.group(1)), int(match.group(2) or 1) or 1, int(match.group(3) or 1) or 1
    if year < 1:
        return None
    try:
        return date(year, month, day)
    except ValueError:
        return date(year, month, 1) if 1 <= month <= 12 else None


def year_reason(text, limit=TODAY):
    """Why an approval date is wrong. Ids: unparsable, before_1390, after_data_date (later than the file's own date)."""
    when = parse_date(text)
    if when is None:
        return "unparsable"
    if when.year < EARLIEST_YEAR:
        return "before_1390"
    if when > limit:
        return "after_data_date"
    return None


def register_dates_reversed(permit, start, approved):
    """True when the register row's own dates run backwards (permit after start, start after approval)."""
    dates = [parse_date(x) for x in (permit, start, approved)]
    dates = [d for d in dates if d]
    return any(a > b for a, b in zip(dates, dates[1:]))


def name_reason(text, address=""):
    text = (text or "").strip()
    if text.lower() in EMPTY_NAMES:
        return "empty_or_placeholder"
    if re.search(r"[\x00-\x1f\ufffd]", text):
        return "bad_characters"
    if len(text) > 60:
        return "too_long"
    if BLOCK_ONLY.match(text) or re.fullmatch(r"[\d\-\s]+", text):
        return "block_name_only"
    if address and text.replace(" ", "") == address.replace(" ", ""):
        return "is_the_address"
    return None


def use_reason(text):
    text = (text or "").strip()
    return "empty_or_placeholder" if text in ("", "-", "없음", "기타", "미분류") else None


def text_reason(text):
    return "empty_or_placeholder" if (text or "").strip().lower() in EMPTY_NAMES else None


def area_reason(area, centroid=None, bbox=None):
    """Why an outline is unusable. Ids: too_few_points, empty_area, under_4m2, huge, outside_city."""
    if area is None:
        return "too_few_points"
    if area <= 0:
        return "empty_area"
    if area < 4.0:
        return "under_4m2"
    if area > 400000:
        return "huge"
    if centroid and bbox and not (bbox[0] <= centroid[0] <= bbox[2] and bbox[1] <= centroid[1] <= bbox[3]):
        return "outside_city"
    return None


def height_differs(a, b):
    return abs(a - b) > max(1.0, .1 * max(a, b))


ROOF_SHAPE = (  # register 기타지붕명 words and OSM roof:shape values, as the fact's roof shape
    (re.compile("돔|궁륭|둥근"), "dome"), (re.compile("팔작|우진각|사모|모임|합각"), "hipped"), (re.compile("박공|맞배|경사|삼각|트러스|뾰족|합판"), "gabled"),
    (re.compile("평스라브|평슬라브|평지붕|스라브|슬라브|슬래브|평옥개|옥상|콘크리트|철근|평"), "flat"),
)
OSM_ROOF = {"flat": "flat", "gabled": "gabled", "hipped": "hipped", "pyramidal": "pyramidal", "dome": "dome", "skillion": "skillion",
            "gambrel": "gambrel", "mansard": "mansard", "half-hipped": "hipped", "round": "dome", "onion": "dome", "cone": "pyramidal",
            "saltbox": "gabled", "hip": "hipped", "pitched": "gabled", "butterfly": "gabled", "sawtooth": "gabled", "barrel": "dome"}
ROOF_MATERIAL = (("기와", "tile"), ("슬레이트", "slate"), ("(철근)콘크리트", "concrete"), ("콘크리트", "concrete"), ("금속", "metal"),
                 ("함석", "metal"), ("징크", "metal"), ("샌드위치", "metal"), ("강판", "metal"), ("유리", "glass"), ("초가", "thatch"), ("억새", "thatch"))
OSM_MATERIAL = {"tile": "tile", "roof_tiles": "tile", "slate": "slate", "metal": "metal", "metal_sheet": "metal", "concrete": "concrete",
                "tar_paper": "tar", "glass": "glass", "thatch": "thatch", "copper": "metal", "stone": "stone"}


def roof_shape_from_register(code, note):
    text = f"{note or ''} {code or ''}"
    for pattern, shape in ROOF_SHAPE:
        if pattern.search(text):
            return shape
    if "기와" in text:
        return "gabled"
    return None


def roof_material_from_register(code, note):
    text = f"{code or ''} {note or ''}"
    for word, material in ROOF_MATERIAL:
        if word in text:
            return material
    return None


OSM_USE = {
    "apartments": "공동주택", "residential": "공동주택", "dormitory": "공동주택", "house": "단독주택", "detached": "단독주택", "semidetached_house": "단독주택",
    "terrace": "단독주택", "bungalow": "단독주택", "farm": "단독주택", "church": "종교시설", "cathedral": "종교시설", "chapel": "종교시설",
    "temple": "종교시설", "mosque": "종교시설", "synagogue": "종교시설", "religious": "종교시설", "shrine": "종교시설", "school": "교육연구시설",
    "kindergarten": "교육연구시설", "university": "교육연구시설", "college": "교육연구시설", "hospital": "의료시설", "clinic": "의료시설",
    "retail": "판매시설", "supermarket": "판매시설", "commercial": "업무시설", "office": "업무시설", "government": "업무시설", "civic": "업무시설",
    "public": "업무시설", "industrial": "공장", "factory": "공장", "warehouse": "창고시설", "hotel": "숙박시설", "stadium": "운동시설",
    "sports_hall": "운동시설", "sports_centre": "운동시설", "parking": "자동차관련시설", "garage": "자동차관련시설", "garages": "자동차관련시설",
    "train_station": "운수시설", "transportation": "운수시설", "theatre": "문화및집회시설", "museum": "문화및집회시설",
}
OSM_AMENITY_USE = {"place_of_worship": "종교시설", "school": "교육연구시설", "university": "교육연구시설", "college": "교육연구시설", "kindergarten": "교육연구시설",
                   "hospital": "의료시설", "clinic": "의료시설", "theatre": "문화및집회시설", "library": "문화및집회시설", "cinema": "문화및집회시설",
                   "townhall": "업무시설", "police": "업무시설", "fire_station": "업무시설", "marketplace": "판매시설", "parking": "자동차관련시설"}
OSM_MATERIAL_WORDS = {"concrete": "철근콘크리트구조", "brick": "벽돌구조", "wood": "목구조", "steel": "철골구조", "stone": "석구조", "glass": "철골구조"}
