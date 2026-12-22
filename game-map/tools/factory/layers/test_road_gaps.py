"""국토지리정보원 도로면 보완 범위와 실패 조건."""
import gzip
import json
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from shapely import box, union_all

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import from_local
from road_gaps import digest, gaps, outline, verified_layer, verified_source


def feature(x, **values):
    return {"ring": list(box(x, 0, x + 5, 10).exterior.coords), **values}


class RoadGaps(unittest.TestCase):
    def setUp(self):
        self.layers = {
            "street": {"data": {"roadSurfaces": [feature(0, role="road_surface"), feature(6, role="sidewalk")],
                                "crosswalks": [feature(12)], "parkingLots": [feature(18)]}},
            "mobility": {"data": {"roads": [feature(24, source="osm", role="service"),
                                           feature(30, source="osm", role="footway"),
                                           feature(80, source="osm", role="primary", recorded=True)],
                                   "bridges": [feature(36)], "bikePaths": [feature(42)]}},
            "surface": {"data": {"water": [feature(48)]}},
            "structures": {"data": {"buildings": [feature(54)]}},
            "edge": {"data": {"buildings": [feature(60)], "bridges": [feature(66)]}}
        }
        self.source = {"road": [(7, from_local(box(0, 0, 96, 10), "0_0"))],
                       "island": [(8, from_local(box(72, 0, 77, 10), "0_0"))]}

    def test_land(self):
        before = json.dumps(self.layers)
        items, result = gaps("0_0", self.layers, self.source)
        painted = union_all([outline(row) for row in items])
        self.assertEqual(json.dumps(self.layers), before)
        self.assertTrue(all(row["role"] == "road_surface" for row in items))
        self.assertEqual(len(set(row["id"] for row in items)), len(items))
        self.assertTrue(painted.covers(box(80, 1, 95, 9)))
        self.assertTrue(box(0, 0, 96, 10).covers(painted))
        for x in range(0, 73, 6):
            self.assertEqual(painted.intersection(box(x, 0, x + 5, 10)).area, 0)
        self.assertAlmostEqual(result["gapM2"], result["filledM2"] + result["remainingM2"], delta=.01)

    def test_holes(self):
        self.source['road'] = [(3, from_local(box(120, 0, 140, 40).difference(box(124, 4, 135, 12)), '0_0'))]
        items, _ = gaps("0_0", self.layers, self.source)
        self.assertEqual(len(items), 1)
        self.assertEqual(len(items[0]["holes"]), 1)
        self.assertEqual(outline(items[0]).intersection(box(124, 4, 135, 12)).area, 0)

    def test_garden_clips_only_new_road(self):
        before, _ = gaps("0_0", self.layers, self.source)
        garden = box(86.12345, -2, 89.34567, 12)
        after, result = gaps("0_0", self.layers, self.source, garden)
        painted = union_all([outline(row) for row in after])
        self.assertTrue(garden.disjoint(painted))
        self.assertTrue(painted.covers(box(80, 1, 86, 9)))
        self.assertTrue(painted.covers(box(90, 1, 95, 9)))
        self.assertEqual(len(after), len({r["id"] for r in after}))
        self.assertTrue(all(r in after for r in before if outline(r).disjoint(garden)))
        self.assertAlmostEqual(result["gapM2"], result["filledM2"] + result["remainingM2"], delta=.01)

    def test_none(self):
        for areas in ([], [(1, from_local(box(30, 0, 35, 10), '0_0'))],
                      [(1, from_local(box(75, 3, 90, 3.2), '0_0'))]):
            self.source["road"] = areas
            items, _ = gaps("0_0", self.layers, self.source)
            self.assertEqual(items, [])

    def test_tamper(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            name = "seoul/ngii/test_N3A_A0010000.zip"
            (root / name).parent.mkdir(parents=True)
            (root / name).write_bytes(b"sample")
            registry = {"groups": [{"sha256": {name: digest(b"sample")}}]}
            self.assertEqual(verified_source(root, "N3A_A0010000", registry)[0], name)
            (root / name).write_bytes(b"change")
            with self.assertRaises(ValueError):
                verified_source(root, "N3A_A0010000", registry)

    def test_layer(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            folder = root / "0_0"
            folder.mkdir()
            raw = b'{"tile":"0_0","layer":"street","data":{}}'
            entry = {"layers": {"street": [digest(raw), len(raw)]}}
            file = folder / ("street-" + digest(raw)[:12] + ".json.gz")
            file.write_bytes(gzip.compress(raw))
            self.assertEqual(verified_layer(root, "0_0", "street", entry)["data"], {})
            file.write_bytes(gzip.compress(raw + b" "))
            with self.assertRaises(ValueError):
                verified_layer(root, "0_0", "street", entry)
