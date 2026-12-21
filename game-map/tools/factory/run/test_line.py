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
import precheck  # noqa: E402
import standing  # noqa: E402


class Sandbox(unittest.TestCase):
    def temp_root(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        return Path(temp.name)


class Standing(Sandbox):
    """지도의 건물마다 한 줄이 있고, 대장 값이 어림값보다 먼저다."""

    def setUp(self):
        self.root = self.temp_root()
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
        self.assertEqual(count, {"filled": 1, "kept": 1})
        rows = json.loads(gzip.open(self.root / "out" / "0_0.json.gz").read())["buildings"]
        self.assertEqual([rows["gis_buildings/1"]["floors"]["use"], rows["gis_buildings/1"]["height"]["use"]], [9, 30.2])
        self.assertEqual(rows["gis_buildings/2"]["floors"]["use"], 1)
        self.assertEqual([rows["gis_buildings/4"]["height"]["use"], rows["gis_buildings/5"]["height"]["use"]], [3.8, 98.6])
        self.assertEqual([rows["osm/way/3"]["use"]["use"], rows["osm/way/3"]["floors"]["use"]], ["공동주택", 9])


class Failures(Sandbox):
    """한 조각이 안 되어도 나머지는 끝까지 간다."""

    def test_source_failure_stops_before_publish(self):
        zone = line.Line.__new__(line.Line)
        zone.wanted, zone.bad, zone.halted = ["0_0", "1_0"], {}, None
        zone.zone, zone.log, zone.steps, zone.notes, zone.left = "unit", lambda text: None, [], {}, []
        zone.call = lambda *args, **kwargs: (False, "source checksum mismatch")
        specs = {step["id"]: step for step in line.MODULES["line"]}
        self.assertFalse(zone.step(specs["read"]))
        self.assertEqual(set(zone.bad), set(zone.wanted))
        self.assertEqual(zone.notes["등록부와 다른 파일"], ["source checksum mismatch"])
        self.assertFalse(zone.step(specs["publish"], lambda: self.fail("지도 반영 호출")))
        self.assertEqual(len(zone.steps), 1)
        self.assertEqual(zone.steps[0]["결과"], "실패")

    def test_each(self):
        made = self.temp_root()
        zone = line.Line.__new__(line.Line)
        zone.wanted, zone.bad, zone.env, zone.text, zone.log = ["0_0", "1_0", "2_0"], {}, {}, made / "log", lambda text: None
        code = "import sys; [open(sys.argv[1] + '/' + t, 'w').close() if t != '1_0' else sys.exit('깨짐') for t in sys.argv[2].split(',')]"
        zone.each("시험", lambda tiles: [sys.executable, "-c", code, made, ",".join(tiles)], lambda tile: [made / tile], cwd=HERE, heavy=False)
        self.assertEqual(list(zone.bad), ["1_0"])
        self.assertEqual(zone.good, ["0_0", "2_0"])


class Precheck(Sandbox):
    """정의 안 된 이름을 넣은 파일을 실제로 잡는다."""

    def test_names(self):
        folder = self.temp_root()
        (folder / "bad.mjs").write_text("export const read = () => unitById.get(1);\n")
        (folder / "good.mjs").write_text("const unitById = new Map();\nexport const read = () => unitById.get(1);\n")
        (folder / "bad.py").write_text("def read():\n    return unit_by_id[1]\n")
        (folder / "good.py").write_text("import os\nfrom pathlib import Path\n\n\ndef read(name, *rest, **more):\n    global kept\n    kept = [Path(x) for x in rest]\n    return os.path, kept, more, name\n")
        self.assertIn("unitById", " ".join(precheck.check([folder / "bad.mjs"])[0]))
        self.assertIn("unit_by_id", " ".join(precheck.check([folder / "bad.py"])[0]))
        self.assertEqual(precheck.check([folder / "good.mjs", folder / "good.py"])[0], [])


class Memory(Sandbox):
    """나란히 돌려도 메모리의 KEEP_FREE만큼 남는다."""

    def test_width(self):
        kept = line.free_share, line.total_gb
        try:
            for share, total in ((.9, 25), (.6, 25), (.45, 25), (.31, 25), (.8, 64)):
                line.free_share, line.total_gb = lambda share=share: share, lambda total=total: total
                width, jobs = line.alongside(8)
                self.assertTrue(width == 1 or (share - line.KEEP_FREE) * total >= width * line.zone_gb(jobs))
                self.assertGreaterEqual(jobs, 2)
        finally:
            line.free_share, line.total_gb = kept


if __name__ == "__main__":
    unittest.main()
