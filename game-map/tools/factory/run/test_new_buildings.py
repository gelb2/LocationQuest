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

    def test_낮게_선_같은_윤곽을_다시_세울_때_제_이름을_빼는_목록에_넣지_않는다(self):
        listed = json.loads((HERE / "new-buildings.json").read_text())["buildings"]
        raised = {b["key"] for b in listed}
        gone = {key for b in listed for key in b.get("gone", [])}
        self.assertEqual(raised & gone, set())


if __name__ == "__main__":
    unittest.main()
