"""구역 명령의 시험: python3 -m unittest game-map/tools/factory/run/test_line.py"""
import gzip
import json
import os
import sys
import tempfile
import unittest
from unittest.mock import patch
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


class Recovery(Sandbox):
    def setUp(self):
        self.root = self.temp_root()
        for stub in (patch.object(line, "RUN", self.root), patch.object(line.zones, "tiles_of", return_value=["0_0", "1_0"]),
                     patch.object(line, "venv", return_value=sys.executable), patch.dict(os.environ)):
            stub.start()
            self.addCleanup(stub.stop)
        self.zone = line.Line("unit", log=lambda text: None, failed=True)
        self.addCleanup(self.zone.lock.release)
        self.zone.file.parent.mkdir()
        self.specs = {step["id"]: step for step in line.MODULES["line"]}

    def test_collect_missing_or_changed_requires_cut(self):
        raw = self.root / "raw"
        for key in line.COLLECTED:
            (raw / key).parent.mkdir(parents=True, exist_ok=True)
            (raw / key).write_bytes(b"abc")
        record = {"tiles": ["0_0", "0_1"], "tools": "v1", "files": line.tilemod.collected_hashes(raw)}
        accepts = lambda: line.tilemod.reusable(raw, record, ["0_0"], "v1")
        self.assertTrue(accepts())
        self.assertFalse(line.tilemod.reusable(raw, record, ["1_0"], "v1"))
        self.assertFalse(line.tilemod.reusable(raw, record, ["0_0"], "v2"))
        target = raw / line.COLLECTED[-1]
        target.write_bytes(b"xyz")
        self.assertFalse(accepts())
        target.unlink()
        self.assertFalse(accepts())

    def test_resolve_rebuilds_stale_and_rechecks_result(self):
        facts = self.root / "facts"
        facts.mkdir()
        expected = {"vworld": {"x": "abc"}}
        def put(key, receipt):
            (facts / (key + ".json.gz")).write_bytes(gzip.compress(json.dumps({
                "inputs": receipt, "tile": key, "buildings": {},
            }).encode()))
        put("0_0", expected)
        put("1_0", {"vworld": {"x": "old"}})
        with patch.object(line, "F", self.root), patch.object(self.zone, "call", side_effect=[
                (True, json.dumps(expected)), (True, "ok")]) as run:
            self.assertEqual(self.zone.resolve(["0_0", "1_0"]), 1)
            self.assertEqual(run.call_count, 2)
            self.assertIn("--only=1_0", run.call_args.args[0])
            self.assertEqual(set(self.zone.bad), {"1_0"})

    def test_source_failure_not_retried_with_previous_layers(self):
        zone = self.zone
        zone.work = self.root
        zone.fresh = True
        with patch.object(zone, "resolve"), patch.object(line.tilemod, "facts_hashes", return_value={"0_0": "x"}), \
                patch.object(line.tilemod, "steps", return_value={}), patch.object(line.tilemod, "reusable", return_value=True), \
                patch.object(line.tilemod, "removed_keys", return_value=[]), patch.object(line.tilemod, "build"), \
                patch.object(zone, "call", return_value=(False, "ingest failed")) as run:
            with self.assertRaisesRegex(RuntimeError, "층 원본 읽기 실패"):
                zone.make(["0_0"])
            run.assert_called_once()
            self.assertEqual(run.call_args.kwargs["env"]["LQ_STEPS"], "collect,ingest")

    def test_retry_missing_left_and_interrupted(self):
        ids = ["0_0", "1_0", "2_0", "3_0", "4_0"]
        prev = {"tiles": dict.fromkeys(ids[:-1], {}), "failed": {"2_0": {}}, "left": [{"조각": "0_0"}], "pending": ["3_0"]}
        self.assertEqual(line.retry_tiles(ids, prev), ["0_0", "2_0", "3_0", "4_0"])
        self.assertEqual(line.retry_tiles(ids, {}), ids)
        self.assertEqual(line.retry_tiles(ids, {**prev, "left": [{"조각": "구역 화면"}]}), ids)
        self.assertEqual(line.retry_tiles(ids, {"tiles": dict.fromkeys(ids, {})}), ids)
        self.assertEqual(line.retry_tiles(ids, {"tiles": dict.fromkeys(ids, {}), "complete": True}), [])

    def test_second_busy_zone_preserves_all_logs_and_locks(self):
        busy = self.root / "lock-busy.pid"
        busy.write_text(str(os.getpid()))
        for name in ("busy", "unit"):
            (self.zone.file.parent / (name + ".log")).write_text("prior")
        with self.assertRaises(SystemExit):
            line.run_zones(["unit", "busy"], log=lambda text: None)
        self.assertEqual(busy.read_text(), str(os.getpid()))
        self.assertFalse(self.zone.lock.path.exists())
        for name in ("busy", "unit"):
            self.assertEqual((self.zone.file.parent / (name + ".log")).read_text(), "prior")
            self.assertFalse((self.zone.file.parent / (name + ".json")).exists())

    def test_parallel_owner_and_replaced_file(self):
        self.zone.reserve()
        other = line.ZoneLock(self.zone.lock.path)
        with self.assertRaises(SystemExit):
            other.acquire()
        other.release()
        self.assertTrue(other.path.exists())
        other.path.unlink()
        other.path.write_text("different")
        self.zone.lock.release()
        self.assertEqual(other.path.read_text(), "different")

    def test_interrupted_close_keeps_prior_and_failure(self):
        zone = self.zone
        line.jsonio.write(zone.file, {"tiles": {"0_0": {"건물": 7}}, "failed": {"1_0": {}}})
        zone.text.write_text("previous")
        zone.reserve()
        zone.open()
        self.assertEqual(line.jsonio.read(zone.file)["pending"], ["1_0"])
        self.assertEqual(next(zone.file.parent.glob("before/*/unit.log")).read_text(), "previous")
        zone.rows = {"1_0": {"건물": 1}}
        codes = []
        zone.close(codes)
        self.assertEqual(codes, [1])
        found = line.jsonio.read(zone.file)
        self.assertFalse(found["complete"])
        self.assertEqual(found["tiles"]["0_0"]["건물"], 7)
        self.assertEqual(line.retry_tiles(zone.all, found), ["1_0"])

    def test_roof_failure_cannot_publish_partial_zone(self):
        zone = self.zone
        zone.reserve()
        zone.call = lambda *args, **kwargs: (False, "bad roof")
        zone.each = lambda *a, **kw: zone.fail("0_0", "지붕색", "bad roof") or "bad roof"
        self.assertFalse(zone.step(self.specs["roofs"]))
        self.assertEqual(zone.good, ["1_0"])
        called = []
        self.assertFalse(zone.step(self.specs["publish"], lambda: called.append(True)))
        self.assertFalse(called)
        self.assertEqual(set(zone.bad), set(zone.all))

    def test_single_tile_retry_cannot_hide_pair_failure(self):
        zone = self.zone
        zone.reserve()
        zone.call = lambda cmd, **kwargs: (len(cmd) == 1, "duplicate")
        with self.assertRaisesRegex(RuntimeError, "묶음 검사 실패"):
            zone.each("모형", lambda ids: ids, lambda tile: [])

    def test_screen_failure_stays_local(self):
        zone = self.zone
        zone.reserve()
        zone.call = lambda *args, **kwargs: (True, "")
        zone.notes["화면"] = [{"문제": ["흐림"]}]
        zone.shown = "흐림"
        zone.shoot = lambda: ["흐림"]
        with patch.object(Path, "write_text", side_effect=AssertionError("공용 설정 변경")):
            line.screens([zone], self.specs["screen"], zone.log)
        self.assertEqual(zone.steps[-1]["결과"], "실패")
        self.assertEqual(zone.left[0]["조각"], "구역 화면")

    def test_screen_unmeasured_only_when_empty(self):
        zone = self.zone
        zone.reserve()
        zone.call = lambda *args, **kwargs: (True, "")
        line.jsonio.write(zone.file.with_suffix(".screen.json"), {"views": [], "draft": 0})
        zone.rows = {tile: {"건물": 1} for tile in zone.all}
        with self.assertRaisesRegex(RuntimeError, "미측정"):
            zone.shoot()
        zone.rows = {tile: {"건물": 0} for tile in zone.all}
        self.assertEqual(zone.shoot(), [])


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
