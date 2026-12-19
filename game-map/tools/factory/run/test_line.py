"""구역 명령의 시험: python3 -m unittest game-map/tools/factory/run/test_line.py"""
import gzip
import json
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import line  # noqa: E402
import standing  # noqa: E402


class Standing(unittest.TestCase):
    """지도의 건물마다 한 줄이 있고, 대장 값이 어림값보다 먼저다."""

    def setUp(self):
        self.root = Path(tempfile.mkdtemp())
        ring = [[0, 0], [10, 0], [10, 8], [0, 8], [0, 0]]
        item = lambda key, **more: {"id": key + ":0", "sourceId": key, "ring": ring, "holes": [], "point": [5, 4], "heightM": 30.2, "floors": 9, "heightQuality": "register_height", "roof": "flat", **more}
        tiles = self.root / "tiles"
        (tiles / "0_0").mkdir(parents=True)
        (tiles / "0_0" / "structures-aaaaaaaaaaaa.json.gz").write_bytes(gzip.compress(json.dumps({"data": {"buildings": [item("gis_buildings/1"), item("gis_buildings/2"), item("gis_buildings/4"), item("gis_buildings/5", heightM=7), item("osm/way/3", role="apartments", floors=None)]}}).encode()))
        (tiles / "index.json").write_text(json.dumps({"tiles": {"0_0": {"layers": {"structures": ["a" * 64, 1]}}}}))
        row = lambda source: {"floors": {"use": 1, "from": source}, "height": {"use": 3.8, "from": source}}
        (self.root / "facts").mkdir()
        (self.root / "facts" / "0_0.json.gz").write_bytes(gzip.compress(json.dumps({"buildings": {"gis_buildings/1": row("x"), "gis_buildings/2": row("v"), "gis_buildings/4": {"floors": {"use": 1, "from": "x"}, "height": {"use": 3.8, "from": "x", "seen": [["r", 30.2, "1", "other_building_on_parcel: 30.2m"]]}}, "gis_buildings/5": {"floors": {"use": 2, "from": "v"}, "height": {"use": 98.6, "from": "v"}}}}).encode()))
        (self.root / "out").mkdir()

    def test_join(self):
        tile, count = standing.join(("0_0", self.root / "facts", self.root / "out", [str(self.root / "tiles")]))
        self.assertEqual(count, {"filled": 1, "kept": 2})
        rows = json.loads(gzip.open(self.root / "out" / "0_0.json.gz").read())["buildings"]
        self.assertEqual([rows["gis_buildings/1"]["floors"]["use"], rows["gis_buildings/1"]["height"]["use"]], [9, 30.2])
        self.assertEqual(rows["gis_buildings/2"]["floors"]["use"], 1)
        self.assertEqual([rows["gis_buildings/4"]["height"]["use"], rows["gis_buildings/5"]["height"]["use"]], [3.8, 7])
        self.assertEqual([rows["osm/way/3"]["use"]["use"], rows["osm/way/3"]["floors"]["use"]], ["공동주택", 9])


class Failures(unittest.TestCase):
    """한 조각이 안 되어도 나머지는 끝까지 간다."""

    def test_each(self):
        made = Path(tempfile.mkdtemp())
        zone = line.Line.__new__(line.Line)
        zone.wanted, zone.bad, zone.text, zone.log = ["0_0", "1_0", "2_0"], {}, made / "log", lambda text: None
        code = "import sys; [open(sys.argv[1] + '/' + t, 'w').close() if t != '1_0' else sys.exit('깨짐') for t in sys.argv[2].split(',')]"
        zone.each("시험", lambda tiles: [sys.executable, "-c", code, made, ",".join(tiles)], lambda tile: [made / tile], cwd=HERE, heavy=False)
        self.assertEqual(list(zone.bad), ["1_0"])
        self.assertEqual(zone.good, ["0_0", "2_0"])


if __name__ == "__main__":
    unittest.main()
