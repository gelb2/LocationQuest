from shapely.geometry import Polygon

from facts import grid


def props(**kw):
    base = {"pnu": "1111010600100630000", "dongCode": "1111010600", "address": "서울특별시 종로구 통의동", "lot": "63", "landType": "1", "ledger": "일반",
            "useCode": "", "use": "업무시설", "structureCode": "", "structure": "철근콘크리트구조", "footprintM2": 0.0, "approved": "1990-01-01",
            "totalM2": 0.0, "lotM2": 0.0, "heightM": 0.0, "buildingNo": "", "violation": "", "ufid": "B1", "stamp": "20261206", "sigungu": "11110",
            "name": "", "block": "", "floors": 0, "basement": 0, "updated": ""}
    base.update(kw)
    return base


def register(**kw):
    base = {"serial": "100", "pnu": "1111010600100630000", "block": "", "role": "주건축물", "kind": "일반건축물", "footprint": 0.0, "total": 0.0, "floors": 0,
            "basement": 0, "height": 0.0, "structure": "철근콘크리트구조", "structure_note": "", "use": "업무시설", "use_note": "", "roof": "(철근)콘크리트",
            "roof_note": "평슬라브", "permit": "", "start": "", "approved": "1990-01-01", "households": 0, "road": "자하문로", "road_main": "18",
            "road_sub": "", "lot_address": "서울특별시 종로구 통의동 63", "elevators": 0, "name": "", "complex": "", "collected": "2024-11-19", "extra": {}, "outer_lots": 0}
    base.update(kw)
    return base


def gather(**kw):
    tile = (0, 0)
    x, y = grid.center(*tile)
    geom = Polygon([(x, y), (x + 10, y), (x + 10, y + 10), (x, y + 10)])
    g = {"tile": tile, "key": "gis_buildings/1", "kind": "gis_buildings", "props": props(), "vref": "row1", "gisNo": "B1", "geom": geom, "repaired": False,
         "area": geom.area, "reg": None, "reg_block": None, "register_note": None, "other_building": False, "ngii": None, "osm_same": None,
         "osm_container": None, "shared": False, "shops": [], "topShopFloor": 0, "entrances": [], "pois": [], "places": [], "planning": [], "parts": [],
         "map_ring_iou": None, "homeParcel": False}
    g.update(kw)
    return g
