"""서울 지도 분할표와 층 제작에 들어가는 원본의 범위를 점검한다."""
import gzip
import hashlib
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(1, str(HERE.parent))
import tiles
import zones
import runner


class Inputs(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        self.source = root / "published"
        self.patch(tiles, "PUBLIC_TILES", self.source)
        self.patch(tiles, "RUN", root / "run")

    def patch(self, obj, key, value):
        p = patch.object(obj, key, value)
        p.start()
        self.addCleanup(p.stop)

    def put(self, root, key, packed=False):
        data = json.dumps({"tile": key}).encode()
        digest = hashlib.sha256(data).hexdigest()
        name = "structures-" + digest[:12] + ".json" + (".gz" if packed else "")
        (root / key).mkdir(parents=True)
        (root / key / name).write_bytes(gzip.compress(data) if packed else data)
        listing = root / "index.json"
        index = json.loads(listing.read_text()) if listing.exists() else {"tiles": {}}
        index["tiles"][key] = {"layers": {"structures": [digest, len(data)]}}
        listing.write_text(json.dumps(index))
        return name

    def test_only_requested_inputs(self):
        other = tiles.work_dir("other") / "public" / "tiles"
        name = self.put(other, "0_0")
        packed = self.put(self.source, "-1_0", True)
        self.put(self.source, "1_0")
        original = (self.source / "index.json").read_bytes()
        base = tiles.layer_input("mine", ["0_0", "-1_0"])
        self.assertEqual(base, tiles.work_dir("mine") / "public" / "tiles")
        index = json.loads((base / "index.json").read_text())
        self.assertEqual(set(index["tiles"]), {"0_0", "-1_0"})
        self.assertEqual(index["revision"], tiles.tile_revision(index["tiles"]))
        self.assertEqual((base / "0_0" / name).read_bytes(), (other / "0_0" / name).read_bytes())
        stage = base / "-1_0" / packed
        src = (self.source / "-1_0" / packed)
        self.assertEqual(stage.read_bytes(), src.read_bytes())
        stage.write_bytes(b"change")
        self.assertNotEqual(stage.read_bytes(), src.read_bytes())
        self.assertEqual((self.source / "index.json").read_bytes(), original)
        self.assertFalse((base / "1_0").exists())
        with self.assertRaisesRegex(FileNotFoundError, "1_-1"):
            tiles.layer_input("mine", ["1_-1"])

    def test_no_implicit_claude(self):
        zone = runner.Zone.__new__(runner.Zone)
        with patch.dict(os.environ, {"LQ_FACTORY_ALLOW_CLAUDE": "0"}):
            for mode in ("real", "auto"):
                zone.mode = mode
                self.assertTrue(zone.can("agents", "run"))
                for op in ("assign", "recheck", "empty", "fix", "apply"):
                    self.assertFalse(zone.can("agents", op), op)
                self.assertFalse(zone.local_only("agents", "run", "real"))
                self.assertFalse(zone.local_only("agents", "assign", "fixture"))

    def test_fixture_registry_never_replaces_source_registry(self):
        zone = runner.Zone.__new__(runner.Zone)
        for mode in ("auto", "real", "fixture"):
            zone.mode = mode
            path, kind = zone.registry()
            self.assertEqual(kind, "fixture" if mode == "fixture" else "real")
            self.assertEqual(path.parent.name, "fixture" if mode == "fixture" else "sources")

    def test_zones(self):
        from facts.build import requested_tiles, zone_tiles
        wanted = zones.map_zones()
        self.assertEqual(len(wanted), 32)
        for key, ids in wanted.items():
            self.assertEqual(zone_tiles(key), [zones.parse(tile) for tile in ids])
            self.assertEqual(requested_tiles(None, key), sorted(zones.parse(tile) for tile in ids))
        with self.assertRaises(ValueError):
            requested_tiles(["-7_-14"], "nowon")


if __name__ == "__main__":
    unittest.main()
