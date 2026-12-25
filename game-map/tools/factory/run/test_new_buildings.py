"""새 건물을 고를 때 조각 경계 너머의 멀쩡한 건물이 남고, 같은 건물이 세울 목록과 뺄 목록에 함께 오르지 않는지 점검한다."""
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

import shapely
from shapely.geometry import box

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import new_buildings as pick

GRID = {"west": 0, "north": 960, "size": 960}


class Book:
    g = GRID
    middle, around = pick.Tiles.middle, pick.Tiles.around


def standing(key, shape, floors):
    return {"sourceId": key, "floors": floors, "heightM": floors * 3, "year": None}, "0_0", shape


def survey(key, shape, floors):
    return dict(key=key, g=shape, floors=floors, tall=None, name=None, use=None, year=None)


class Picked(unittest.TestCase):
    def pick(self, maps, surveys):
        """조각 0_0(동쪽 경계 x=960)의 후보를 낸다."""
        with patch.object(pick, "book_of", lambda folder: Book()), patch.object(pick, "standing_in", lambda folder, tile: maps.get(tile, [])), patch.object(pick, "surveyed", lambda tile: surveys.get(tile, [])):
            return pick.candidates(("", "0_0", 100))

    def test_조각_경계_너머에_지금도_선_건물은_빼지_않는다(self):
        # 새 건물은 경계 안쪽 20m, 이웃 건물은 경계 밖 20m에 있다. 둘은 같은 필지다.
        tower, neighbour, razed = box(900, 400, 940, 430), box(980, 400, 1010, 430), box(980, 440, 1000, 450)
        found = self.pick({"1_0": [standing("gis_buildings/now", neighbour, 12), standing("gis_buildings/old", razed, 2)]},
                          {"0_0": [survey("ngii/tower", tower, 20)], "1_0": [survey("ngii/now", neighbour, 12)]})
        self.assertEqual([q["key"] for q in found], ["ngii/tower"])
        gone, _, touched = pick.replaced(found[0], tower, 60, 2020, box(880, 380, 1040, 460), {})
        self.assertEqual([b["key"] for b in gone], ["gis_buildings/old"])
        self.assertFalse(touched)

    def test_대장에_그대로_남은_건물은_같은_필지에_있어도_빼지_않는다(self):
        # 병원 필지에 1982년 본관이 새 병동과 함께 서 있다. 1970년 건물은 대장에서 지워졌다.
        tower, old, razed = box(500, 400, 560, 440), box(580, 400, 650, 440), box(500, 460, 540, 480)
        rows = [("gis_buildings/old", old, 6, 1982), ("gis_buildings/razed", razed, 2, 1970)]
        found = self.pick({"0_0": [({"sourceId": key, "floors": floors, "heightM": floors * 3, "year": year}, "0_0", g) for key, g, floors, year in rows]}, {"0_0": [survey("ngii/tower", tower, 22)]})
        book = [dict(approved="19821201", floors=6, footprint=old.area * .95), dict(approved="20090323", floors=22, footprint=tower.area)]
        gone, _, touched = pick.replaced(found[0], tower, 90, 2009, box(480, 380, 700, 500), {}, book)
        self.assertEqual([b["key"] for b in gone], ["gis_buildings/razed"])
        self.assertFalse(touched)

    def test_지금_다른_건물이_선_자리의_옛_도형은_그_건물을_세울_때까지_둔다(self):
        tower, old, shop, under = box(500, 400, 560, 440), box(580, 400, 620, 440), box(580, 400, 605, 440), box(510, 410, 540, 430)
        found = self.pick({"0_0": [standing("gis_buildings/old", old, 2), standing("gis_buildings/under", under, 2)]}, {"0_0": [survey("ngii/tower", tower, 22), survey("ngii/shop", shop, 4)]})
        tall = next(q for q in found if q["key"] == "ngii/tower")
        self.assertEqual([b["key"] for b in pick.replaced(tall, tower, 66, 2020, box(480, 380, 700, 500), {})[0]], ["gis_buildings/under"])

    def test_낮게_선_같은_윤곽을_다시_세울_때_제_이름을_빼는_목록에_넣지_않는다(self):
        listed = json.loads((HERE / "new-buildings.json").read_text())["buildings"]
        raised = {b["key"] for b in listed}
        gone = {key for b in listed for key in b.get("gone", [])}
        self.assertEqual(raised & gone, set())

    def test_두_동이_옛_건물_하나의_자리에_서면_한_동이_뺀_뒤_다른_동을_다시_잰다(self):
        # 센터필드: 옛 24층 하나를 36층 두 동으로 다시 지었다. 옛 건물이 남아 있는 동안에는 둘째 동이 "이미 섬"으로 보인다.
        west, east, old = box(500, 400, 540, 450), box(560, 400, 600, 450), box(510, 400, 600, 450)
        found = self.pick({"0_0": [standing("gis_buildings/old", old, 24)]}, {"0_0": [survey("ngii/west", west, 36), survey("ngii/east", east, 36)]})
        second = next(q for q in found if q["key"] == "ngii/east")
        self.assertGreaterEqual(second["top"], pick.LOW * 36)
        again = pick.cleared(second, {"gis_buildings/old"})
        self.assertEqual((again["top"], again["cover"], again["near"]), (0, 0, []))
        self.assertIsNone(pick.cleared(second, {"gis_buildings/other"}))

    def test_공사_중에_그린_층수_없는_OSM_윤곽은_새_건물이_대신한다(self):
        tower, outline = box(500, 400, 540, 430), box(502, 402, 535, 440)
        plan = ({"sourceId": "osm/way/1", "floors": None, "heightM": None, "year": None}, "0_0", outline)
        found = self.pick({"0_0": [plan]}, {"0_0": [survey("ngii/tower", tower, 32), dict(survey("osm/way/1", outline, 0))]})
        gone, _, touched = pick.replaced(next(q for q in found if q["key"] == "ngii/tower"), tower, 100, 2025, tower.buffer(20), {})
        self.assertEqual([b["key"] for b in gone], ["osm/way/1"])
        self.assertFalse(touched)

    def test_같은_단지_이름만_같다고_본다(self):
        for a, b, same in (("래미안원베일리아파트", "래미안 원베일리 114동", True), ("가톨릭대학교간호대학", "가톨릭대학교 서울성모병원", True), ("강남성모병원", "가톨릭대학교 서울성모병원", False), ("101동", "101동", False), (None, "센터필드", False)):
            self.assertEqual(pick.kin(a, b), same, (a, b))

    def test_수치지도의_낮은_옛_윤곽이_OSM의_고층을_밀어내지_않는다(self):
        def row(key, shape, said):
            return dict(key=key, g=shape.wkb_hex, said=said, all=[key], names=[], osm=0, year=None, tall=None, use=None)
        tower, old, same = box(0, 0, 30, 30), box(5, 5, 25, 40), box(1, 1, 30, 30)
        self.assertEqual([q["key"] for q in pick.one_each([row("osm/way/1", tower, 17), row("ngii/old", old, 1)])], ["osm/way/1"])
        self.assertEqual([q["key"] for q in pick.one_each([row("osm/way/1", tower, 17), row("ngii/same", same, 16)])], ["ngii/same"])


if __name__ == "__main__":
    unittest.main()
