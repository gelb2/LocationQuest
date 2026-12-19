"""Counts over the entries of the facts files: what each source supplied, how often a later source stood in, where sources disagree,
what was left empty."""
from collections import Counter, defaultdict

from . import rules

FIELDS = ("outline", "floors", "height", "roof", "use", "structure", "approved", "name", "address", "entrance")
FIRST = {"outline": "v", "floors": "v", "height": "v", "roof": "o", "use": "v", "structure": "v", "approved": "v", "name": "b", "address": "r", "entrance": "e"}


VWORLD_COLUMN = {"violation": "A20", "buildingNo": "A19", "lotM2": "A15", "coveragePct": "A17", "farPct": "A18", "totalM2": "A14", "footprintM2": "A12",
                 "basement": "A27", "landType": "A6", "ledger": "A7", "sigungu": "A23", "stamp": "A22", "updated": "A28"}
REGISTER_COLUMN = {"lot_area": "대지면적", "coverage": "건폐율", "far": "용적률", "far_area": "용적률산정연면적", "total_all": "총동연면적", "annex_count": "부속건축물수",
                   "annex_area": "부속건축물면적", "emergency_lifts": "비상용승강기수", "families": "가구수", "units": "호수", "special_name": "특수지명",
                   "block_no": "블록번호", "lot_no": "로트번호", "start": "착공일자", "indoor_mech_n": "옥내기계식대수", "indoor_mech_m2": "옥내기계식면적",
                   "outdoor_mech_n": "옥외기계식대수", "outdoor_mech_m2": "옥외기계식면적", "indoor_self_n": "옥내자주식대수", "indoor_self_m2": "옥내자주식면적",
                   "outdoor_self_n": "옥외자주식대수", "outdoor_self_m2": "옥외자주식면적", "energy": "에너지효율등급값", "energy_saving": "에너지절감률", "epi": "EPI점수",
                   "eco": "친환경건축물등급값", "eco_score": "친환경건축물인증점수", "smart": "지능형건축물등급값", "smart_score": "지능형건축물인증점수",
                   "seismic": "내진설계적용여부", "seismic_note": "내진능력내용", "ledger_kind": "대장종류코드명", "ledger": "대장구분코드명", "road_ground": "새주소지상지하구분코드명"}


def new():
    return {"buildings": 0, "byKind": Counter(), "adopted": defaultdict(Counter), "fallback": Counter(), "differs": Counter(), "empty": Counter(),
            "rejected": defaultdict(Counter), "notes": Counter(), "landmarks": 0, "withShops": 0, "register": Counter(), "ngiiMatched": 0,
            "osmMatched": 0, "sharedOutline": 0, "mapRingKept": 0, "heritage": 0, "redevListed": 0, "permitFloors": 0, "permitStructure": 0, "aptDongFloors": 0, "permitListed": 0, "apartmentListed": 0, "removedBySignal": Counter(), "otherBuildingOld": 0, "otherBuildingNarrow": 0, "otherBuildingReverted": 0, "finding": Counter(), "steps": defaultdict(Counter), "vworldColumns": Counter(), "registerColumns": Counter(), "shopColumns": Counter()}


def add(stats, key, e):
    stats["buildings"] += 1
    stats["byKind"][e["x"]["kind"]] += 1
    for field in FIELDS:
        item = e[field]
        letter = item.get("from") if field != "outline" else item.get("use")
        if letter:
            stats["adopted"][field][letter] += 1
            if letter != FIRST[field]:
                stats["fallback"][field] += 1
        if item.get("differs") or (field == "outline" and any(v < rules.OUTLINE_DIFFERS for v in item["iou"].values())):
            stats["differs"][field] += 1
        for row in item.get("seen", []):
            if len(row) > 3:
                stats["rejected"][field][f"{row[0]}:{row[3].split(':')[0]}"] += 1
    for field in e["empty"]:
        stats["empty"][field] += 1
    for note in e["notes"]:
        stats["notes"][note.split(":")[0].split(" ")[0]] += 1
    stats["landmarks"] += bool(e["x"]["landmark"])
    stats["withShops"] += bool(e["shops"])
    reg = e["x"]["register"]
    stats["register"]["matched" if reg else "none"] += 1
    stats["ngiiMatched"] += "n" in e["outline"]["iou"]
    stats["osmMatched"] += "o" in e["outline"]["iou"]
    stats["sharedOutline"] += bool(e["outline"]["shared"])
    stats["mapRingKept"] += e["outline"]["ring"] is not None
    for k in e["x"].get("vworld", {}):
        stats["vworldColumns"][VWORLD_COLUMN[k]] += 1
    reg = e["x"]["register"]
    if reg:
        for k in reg["extra"]:
            stats["registerColumns"][REGISTER_COLUMN[k]] += 1
        stats["registerColumns"]["부속건축물(행)"] += bool(reg["annexes"])
        stats["registerColumns"]["외필지수"] += bool(reg["outerLots"])
        stats["registerColumns"]["세대수"] += bool(reg["households"])
        stats["registerColumns"]["승용승강기수"] += bool(e["lift"])
    if e["x"]["groundShops"]:
        for col in ("상호명", "지점명", "상권업종중분류명", "상권업종소분류명", "층정보", "호정보", "경도", "위도"):
            stats["shopColumns"][col] += 1
    if e["shops"]:
        stats["shopColumns"]["상권업종대분류명"] += 1
        stats["shopColumns"]["층정보"] += 1
    stats["heritage"] += bool(e["x"].get("heritage"))
    stats["redevListed"] += bool(e["x"].get("redevelopment"))
    stats["permitListed"] += bool(e["x"].get("permit"))
    stats["permitFloors"] += bool((e["x"].get("permit") or {}).get("floors"))
    stats["permitStructure"] += bool((e["x"].get("permit") or {}).get("structure") or (e["x"].get("permit") or {}).get("roof"))
    stats["aptDongFloors"] += bool((e["x"].get("apartment") or {}).get("dongFloors"))
    stats["apartmentListed"] += bool(e["x"].get("apartment"))
    ob = e["x"].get("otherBuilding") or {}
    stats["otherBuildingOld"] += bool(ob.get("old"))
    stats["otherBuildingNarrow"] += bool(ob.get("narrow"))
    stats["otherBuildingReverted"] += bool(ob.get("old")) and not ob.get("narrow")
    for item in e.get("find", {}).get("items", []):
        stats["finding"][item] += 1
    for field in ("floors", "height", "roof", "use", "structure", "approved", "name", "entrance"):
        stats["steps"][field][e[field].get("step") or ("찾는 중" if e[field].get("state") == "찾는 중" else "끝남(주택 이름)")] += 1


def merge(into, other):
    into["buildings"] += other["buildings"]
    for key in ("byKind", "fallback", "differs", "empty", "notes", "register", "vworldColumns", "registerColumns", "shopColumns", "finding", "removedBySignal"):
        into[key].update(other[key])
    for key in ("adopted", "rejected", "steps"):
        for field, counter in other[key].items():
            into[key][field].update(counter)
    for key in ("landmarks", "withShops", "ngiiMatched", "osmMatched", "sharedOutline", "mapRingKept", "heritage", "redevListed", "permitFloors", "permitStructure", "aptDongFloors", "permitListed", "apartmentListed", "otherBuildingOld", "otherBuildingNarrow", "otherBuildingReverted"):
        into[key] += other[key]
    return into


def plain(stats):
    stats.setdefault("keptRoof", 0)
    return {k: ({f: dict(c) for f, c in sorted(v.items())} if isinstance(v, defaultdict) else dict(v) if isinstance(v, Counter) else v) for k, v in stats.items()}
